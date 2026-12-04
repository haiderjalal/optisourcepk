-- ============================================================================
-- Retail optical shop (OpticShop), 0002 security hardening
--
-- Copied from 20261116000000_security_hardening.sql in the OpticShop project. Every public.* reference
-- now points at the retail schema. This replaces the wholesale-copy script
-- that was on this branch earlier. Run 0001, then 0002, once per project.
--
-- Not per-schema: the storage.objects policies and the "branding" bucket are
-- project-wide. Check the project does not already use that bucket id.
-- ============================================================================

-- OpticShop — security hardening.
-- Apply after 20260927000000_init.sql. Writes go through staff-checked functions, prices
-- are verified on the server, and the owner alone changes shop settings and the logo.

-- ─── Access helpers ─────────────────────────────────────────────────────────

create function retail.is_owner() returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from retail.staff where user_id = (select auth.uid()) and role = 'owner')
$$;

-- Every write function starts here, so a missing staff check cannot be forgotten in one place.
create function retail.require_staff() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not retail.is_staff() then
    raise exception using errcode = '42501', message = 'Permission denied.';
  end if;
end $$;

revoke execute on function retail.is_staff(), retail.shop_today(), retail.is_owner(), retail.require_staff()
  from public, anon;
grant execute on function retail.is_staff(), retail.shop_today(), retail.is_owner(), retail.require_staff()
  to authenticated;

-- ─── Rate limiting (fixed window, counted in Postgres so every instance shares it) ──

create table retail.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
-- No policies and no grants: only the security definer function below reads or writes it.
alter table retail.rate_limits enable row level security;
revoke all on retail.rate_limits from public, anon, authenticated;

-- Returns true while the caller is within the limit for this key.
create function retail.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => p_window_seconds);
  v_hits integer;
begin
  if p_key is null or length(p_key) > 200 or p_limit < 1 or p_window_seconds < 1 then
    raise exception 'Invalid rate limit.';
  end if;

  insert into retail.rate_limits as r (key, window_start, hits) values (p_key, v_now, 1)
  on conflict (key) do update set
    window_start = case when r.window_start < v_now - v_window then v_now else r.window_start end,
    hits         = case when r.window_start < v_now - v_window then 1 else r.hits + 1 end
  returning hits into v_hits;

  -- Old windows can never block anyone again, so keep the table small.
  delete from retail.rate_limits where window_start < v_now - interval '1 day';

  return v_hits <= p_limit;
end $$;
-- Internal: callers never pass a limit or window. Otherwise a caller could reset its own
-- counter by sending a 1-second window. The only entry point is count_attempt() below.
revoke execute on function retail.hit_rate_limit(text, integer, integer) from public, anon, authenticated;

-- Fixed policies, chosen by scope name. Anything else is refused.
create function retail.count_attempt(p_scope text, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
  v_window integer;
begin
  if p_key is null or p_key = '' then
    raise exception 'Invalid rate limit.';
  end if;

  case p_scope
    when 'sign_in_ip' then
      v_limit := 30;
      v_window := 15 * 60;
    when 'sign_in_account' then
      v_limit := 10;
      v_window := 15 * 60;
    when 'sign_up_ip' then
      v_limit := 5;
      v_window := 60 * 60;
    when 'invoice_ip' then
      v_limit := 120;
      v_window := 60;
    else
      raise exception 'Unknown rate limit.';
  end case;

  return retail.hit_rate_limit(p_scope || ':' || p_key, v_limit, v_window);
end $$;
revoke execute on function retail.count_attempt(text, text) from public;
grant execute on function retail.count_attempt(text, text) to anon, authenticated;

-- ─── Orders: prices verified on the server ──────────────────────────────────

-- Stock lines take their price from the stock list. A browser that sends a different price
-- is refused (P0003, logged), so the counter sees the change before any money is taken.
-- Free-text lines (no stock item) keep the price typed at the counter.
create or replace function retail.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_customer uuid;
  v_order uuid;
  v_no bigint;
  v_subtotal numeric(12, 2);
  v_discount numeric(12, 2) := coalesce((p ->> 'discount')::numeric, 0);
  v_advance numeric(12, 2) := coalesce((p ->> 'advance')::numeric, 0);
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_stock_price numeric(12, 2);
  v_stock_name text;
begin
  perform retail.require_staff();

  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then
    raise exception 'Add at least one item.';
  end if;

  for v_line in select value from jsonb_array_elements(p -> 'items') loop
    if nullif(v_line ->> 'item_id', '') is not null then
      select i.price, concat_ws(' ', i.brand, i.name)
        into v_stock_price, v_stock_name
        from retail.items i
       where i.id = (v_line ->> 'item_id')::uuid and i.archived_at is null;
      if not found then
        raise exception 'One of the items is no longer in stock. Refresh the order and try again.';
      end if;
      if abs(coalesce((v_line ->> 'price')::numeric, -1) - v_stock_price) > 0.001 then
        raise exception 'The price of % is now %. Refresh the order and try again.', v_stock_name, v_stock_price
          using errcode = 'P0003';
      end if;
    end if;
    v_lines := v_lines || jsonb_build_array(v_line);
  end loop;

  insert into retail.customers (name, phone, address)
  values (trim(p ->> 'name'), p ->> 'phone', nullif(trim(p ->> 'address'), ''))
  on conflict (phone, (lower(name))) do update
    set name = excluded.name,
        address = coalesce(excluded.address, retail.customers.address)
  returning id into v_customer;

  select coalesce(sum((l ->> 'qty')::integer * (l ->> 'price')::numeric), 0)
    into v_subtotal
    from jsonb_array_elements(v_lines) l;

  if v_discount > v_subtotal then
    raise exception 'The discount is more than the order total.';
  end if;
  if v_advance > v_subtotal - v_discount then
    raise exception 'The advance is more than the order total.';
  end if;

  insert into retail.orders (
    customer_id, order_date, delivery_date, rx_source, rx, prescribed_by, checked_by,
    lens_source, lab_name, subtotal, discount, remarks
  ) values (
    v_customer,
    coalesce((p ->> 'order_date')::date, retail.shop_today()),
    (p ->> 'delivery_date')::date,
    coalesce(p ->> 'rx_source', 'own'),
    nullif(p -> 'rx', 'null'::jsonb),
    nullif(trim(p ->> 'prescribed_by'), ''),
    nullif(trim(p ->> 'checked_by'), ''),
    coalesce(p ->> 'lens_source', 'stock'),
    nullif(trim(p ->> 'lab_name'), ''),
    v_subtotal,
    v_discount,
    nullif(trim(p ->> 'remarks'), '')
  )
  returning id, order_no into v_order, v_no;

  insert into retail.order_items (order_id, item_id, description, qty, price)
  select v_order, nullif(l ->> 'item_id', '')::uuid, trim(l ->> 'description'),
         (l ->> 'qty')::integer, (l ->> 'price')::numeric
    from jsonb_array_elements(v_lines) l;

  update retail.items i
     set qty = i.qty - x.qty
    from (
      select (l ->> 'item_id')::uuid as item_id, sum((l ->> 'qty')::integer) as qty
        from jsonb_array_elements(v_lines) l
       where nullif(l ->> 'item_id', '') is not null
       group by 1
    ) x
   where i.id = x.item_id;

  if v_advance > 0 then
    insert into retail.payments (order_id, amount, method)
    values (v_order, v_advance, coalesce(p ->> 'method', 'cash'));
  end if;

  return jsonb_build_object('id', v_order, 'order_no', v_no);
end $$;

-- The payment guard locks the order row (FOR UPDATE), which needs UPDATE rights that staff
-- no longer have on orders. Run it as the definer; the checks themselves are unchanged.
create or replace function retail.guard_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_total numeric;
  v_status text;
  v_paid numeric;
begin
  select total, status into v_total, v_status from retail.orders where id = new.order_id for update;
  if v_status = 'cancelled' then
    raise exception 'This order is cancelled, so it cannot take a payment.';
  end if;
  select coalesce(sum(amount), 0) into v_paid from retail.payments where order_id = new.order_id;
  if v_paid + new.amount > v_total then
    raise exception 'That is more than the balance due.';
  end if;
  return new;
end $$;

-- Status changes and deliveries become staff-checked functions too.
create or replace function retail.set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  perform retail.require_staff();

  select status into v_old from retail.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_old = 'cancelled' then
    raise exception 'This order is cancelled.';
  end if;
  if v_old = p_status then
    return;
  end if;
  -- Goods handed over are not put back on the shelf.
  if v_old = 'delivered' and p_status = 'cancelled' then
    raise exception 'A delivered order cannot be cancelled.';
  end if;

  update retail.orders
     set status = p_status,
         delivered_at = case when p_status = 'delivered' then now() end
   where id = p_order;

  if p_status = 'cancelled' then
    update retail.items i
       set qty = i.qty + x.qty
      from (
        select item_id, sum(qty) as qty from retail.order_items
         where order_id = p_order and item_id is not null
         group by 1
      ) x
     where i.id = x.item_id;
  end if;
end $$;

create or replace function retail.deliver_order(p_order uuid, p_method text default 'cash') returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_balance numeric;
begin
  perform retail.require_staff();

  perform 1 from retail.orders where id = p_order and status <> 'cancelled' for update;
  if not found then
    raise exception 'Order not found or cancelled.';
  end if;

  select o.total - coalesce((select sum(amount) from retail.payments where order_id = o.id), 0)
    into v_balance
    from retail.orders o where o.id = p_order;

  if v_balance > 0 then
    insert into retail.payments (order_id, amount, method) values (p_order, v_balance, p_method);
  end if;
  perform retail.set_order_status(p_order, 'delivered');
  return greatest(v_balance, 0);
end $$;

drop function retail.adjust_stock(uuid, integer);
create function retail.adjust_stock(p_item uuid, p_delta integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_qty integer;
begin
  perform retail.require_staff();

  update retail.items set qty = qty + p_delta where id = p_item returning qty into v_qty;
  if not found then
    raise exception 'That item no longer exists.';
  end if;
  return v_qty;
end $$;
revoke execute on function retail.adjust_stock(uuid, integer) from public, anon;
grant execute on function retail.adjust_stock(uuid, integer) to authenticated;

-- ─── Row Level Security: write only what the app really writes ──────────────

-- Lines, payments and orders are created by create_order / addPayment / set_order_status.
-- Nobody edits or deletes them directly, so the guards cannot be skipped.
drop policy "staff all" on retail.customers;
create policy "staff read customers" on retail.customers
  for select to authenticated using ((select retail.is_staff()));

drop policy "staff all" on retail.items;
create policy "staff read items" on retail.items
  for select to authenticated using ((select retail.is_staff()));
create policy "staff add items" on retail.items
  for insert to authenticated with check ((select retail.is_staff()));
create policy "staff edit items" on retail.items
  for update to authenticated using ((select retail.is_staff())) with check ((select retail.is_staff()));

drop policy "staff all" on retail.orders;
create policy "staff read orders" on retail.orders
  for select to authenticated using ((select retail.is_staff()));

drop policy "staff all" on retail.order_items;
create policy "staff read order items" on retail.order_items
  for select to authenticated using ((select retail.is_staff()));

drop policy "staff all" on retail.payments;
create policy "staff read payments" on retail.payments
  for select to authenticated using ((select retail.is_staff()));
create policy "staff add payments" on retail.payments
  for insert to authenticated with check ((select retail.is_staff()));

drop policy "staff all" on retail.expenses;
create policy "staff read expenses" on retail.expenses
  for select to authenticated using ((select retail.is_staff()));
create policy "staff add expenses" on retail.expenses
  for insert to authenticated with check ((select retail.is_staff()));
create policy "staff delete expenses" on retail.expenses
  for delete to authenticated using ((select retail.is_staff()));

-- Settings change only for the owner. Staff can still read them.
drop policy "staff update settings" on retail.settings;
create policy "owner update settings" on retail.settings
  for update to authenticated using ((select retail.is_owner())) with check ((select retail.is_owner()));

-- Column grants match the policies above. Anything not listed here is denied.
revoke all on retail.customers, retail.items, retail.orders, retail.order_items, retail.payments, retail.expenses
  from anon, authenticated;
grant select on retail.customers, retail.orders, retail.order_items, retail.payments to authenticated;
grant select, insert, update on retail.items to authenticated;
grant select, insert on retail.payments to authenticated;
grant select, insert, delete on retail.expenses to authenticated;

-- ─── Money: NaN is a number to Postgres and would pass every >= 0 and > 0 check ───

alter table retail.items add constraint items_money_is_number check (cost <> 'NaN' and price <> 'NaN');
alter table retail.order_items add constraint order_items_price_is_number check (price <> 'NaN');
alter table retail.payments add constraint payments_amount_is_number check (amount <> 'NaN');
alter table retail.expenses add constraint expenses_amount_is_number check (amount <> 'NaN');

-- Money entries are recorded under the signed-in account, not whatever id a caller sends.
drop policy "staff add payments" on retail.payments;
create policy "staff add payments" on retail.payments
  for insert to authenticated
  with check ((select retail.is_staff()) and created_by = (select auth.uid()));

drop policy "staff add expenses" on retail.expenses;
create policy "staff add expenses" on retail.expenses
  for insert to authenticated
  with check ((select retail.is_staff()) and created_by = (select auth.uid()));

-- ─── Logo: only files this app uploads to the branding bucket ───────────────

-- NOT VALID: existing rows are not re-checked, but every new or changed logo_url must match.
alter table retail.settings add constraint settings_logo_is_branding_upload check (
  logo_url is null or logo_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/branding/[A-Za-z0-9._-]+$'
) not valid;

drop policy "staff upload branding" on storage.objects;
drop policy "staff update branding" on storage.objects;
create policy "owner upload branding" on storage.objects
  for insert to authenticated with check (bucket_id = 'branding' and (select retail.is_owner()));
create policy "owner update branding" on storage.objects
  for update to authenticated
  using (bucket_id = 'branding' and (select retail.is_owner()))
  with check (bucket_id = 'branding' and (select retail.is_owner()));
