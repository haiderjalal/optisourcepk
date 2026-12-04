-- ============================================================================
-- Retail app: purchase price per order line
--
-- Each frame or lens line now records what the shop paid for it (cost) next to
-- the price it is sold for (price). Typed lines take the cost entered on the
-- form; stock lines take the value sent with the line. Run after 0001 to 0003.
-- ============================================================================

alter table retail.order_items
  add column if not exists cost numeric(12, 2) not null default 0 check (cost >= 0);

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

  insert into retail.order_items (order_id, item_id, description, qty, price, cost)
  select v_order, nullif(l ->> 'item_id', '')::uuid, trim(l ->> 'description'),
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

  if v_advance > 0 then
    insert into retail.payments (order_id, amount, method)
    values (v_order, v_advance, coalesce(p ->> 'method', 'cash'));
  end if;

  return jsonb_build_object('id', v_order, 'order_no', v_no);
end $$;
