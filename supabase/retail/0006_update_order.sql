-- ============================================================================
-- Retail app: edit a saved order
--
-- Replaces the prescription-only edit (0005). Saves everything on an order in
-- one step: customer, dates, prescription, notes and items.
--
-- Rules:
--   - A cancelled order cannot be edited.
--   - Items and prices are locked once an order is delivered.
--   - The new total cannot be less than what has already been paid.
--   - Stock follows the items: old lines go back on the shelf, new lines come off.
-- Payments are not changed here. Run after 0001 to 0005.
-- ============================================================================

create or replace function retail.update_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order retail.orders%rowtype;
  v_customer uuid;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_stock_price numeric(12, 2);
  v_stock_name text;
  v_subtotal numeric(12, 2);
  v_discount numeric(12, 2) := coalesce((p ->> 'discount')::numeric, 0);
  v_paid numeric(12, 2);
  v_items_changed boolean;
begin
  perform retail.require_staff();

  select * into v_order from retail.orders where id = (p ->> 'order_id')::uuid for update;
  if not found then
    raise exception 'That order was not found.';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'A cancelled order cannot be edited.';
  end if;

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

  with incoming as (
    select nullif(n.item_id, '')::uuid as item_id, trim(n.description) as description,
           n.qty, n.price::numeric(12, 2) as price, coalesce(n.cost, 0)::numeric(12, 2) as cost
      from jsonb_to_recordset(v_lines)
           as n(item_id text, description text, qty integer, price numeric, cost numeric)
  ), current_lines as (
    select item_id, description, qty, price, cost
      from retail.order_items
     where order_id = v_order.id
  )
  select not (
    (select count(*) from incoming) = (select count(*) from current_lines)
    and not exists (select 1 from (select * from incoming except select * from current_lines) d)
    and not exists (select 1 from (select * from current_lines except select * from incoming) e)
  ) into v_items_changed;

  if v_order.status = 'delivered' and v_items_changed then
    raise exception 'Items and prices are locked after delivery.';
  end if;

  select coalesce(sum((l ->> 'qty')::integer * (l ->> 'price')::numeric), 0)
    into v_subtotal
    from jsonb_array_elements(v_lines) l;

  select coalesce(sum(amount), 0) into v_paid
    from retail.payments
   where order_id = v_order.id;

  if v_discount > v_subtotal then
    raise exception 'The discount is more than the order total.';
  end if;
  if v_paid > v_subtotal - v_discount then
    raise exception 'The new total is below the amount already paid.';
  end if;

  insert into retail.customers (name, phone, address)
  values (trim(p ->> 'name'), p ->> 'phone', nullif(trim(p ->> 'address'), ''))
  on conflict (phone, (lower(name))) do update
    set name = excluded.name,
        address = coalesce(excluded.address, retail.customers.address)
  returning id into v_customer;

  -- Put the old lines back on the shelf, then take the new ones off it.
  update retail.items i
     set qty = i.qty + x.qty
    from (
      select item_id, sum(qty) as qty
        from retail.order_items
       where order_id = v_order.id and item_id is not null
       group by item_id
    ) x
   where i.id = x.item_id;

  delete from retail.order_items where order_id = v_order.id;

  insert into retail.order_items (order_id, item_id, description, qty, price, cost)
  select v_order.id, nullif(l ->> 'item_id', '')::uuid, trim(l ->> 'description'),
         (l ->> 'qty')::integer, (l ->> 'price')::numeric,
         coalesce((l ->> 'cost')::numeric, 0)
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

  update retail.orders
     set customer_id = v_customer,
         order_date = coalesce((p ->> 'order_date')::date, v_order.order_date),
         delivery_date = (p ->> 'delivery_date')::date,
         rx_source = coalesce(p ->> 'rx_source', 'own'),
         rx = case when coalesce(p ->> 'rx_source', 'own') = 'none' then null
                   else nullif(p -> 'rx', 'null'::jsonb) end,
         prescribed_by = nullif(trim(p ->> 'prescribed_by'), ''),
         checked_by = nullif(trim(p ->> 'checked_by'), ''),
         lens_source = coalesce(p ->> 'lens_source', 'stock'),
         lab_name = nullif(trim(p ->> 'lab_name'), ''),
         subtotal = v_subtotal,
         discount = v_discount,
         remarks = nullif(trim(p ->> 'remarks'), '')
   where id = v_order.id;

  return jsonb_build_object('id', v_order.id);
end $$;

revoke all on function retail.update_order(jsonb) from public, anon;
grant execute on function retail.update_order(jsonb) to authenticated;
