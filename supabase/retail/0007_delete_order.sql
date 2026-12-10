-- ============================================================================
-- Retail app: delete an order entered by mistake
--
-- Rules:
--   - A delivered order cannot be deleted: the goods have left the shop.
--   - An order with any payment cannot be deleted: deleting it would erase
--     money that was actually received. Cancel it instead.
--   - An open order (pending, at lab, ready) gives its lines back to stock
--     first, exactly as cancelling does. A cancelled order has already done so.
--   - The order's lines go with it (on delete cascade).
--
-- Run after 0001 to 0006.
-- ============================================================================

create or replace function retail.delete_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  perform retail.require_staff();

  select status into v_status from retail.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_status = 'delivered' then
    raise exception 'A delivered order cannot be deleted.';
  end if;
  if exists (select 1 from retail.payments where order_id = p_order) then
    raise exception 'This order has payments recorded, so it cannot be deleted. Cancel it instead.';
  end if;

  if v_status <> 'cancelled' then
    update retail.items i
       set qty = i.qty + x.qty
      from (
        select item_id, sum(qty) as qty from retail.order_items
         where order_id = p_order and item_id is not null
         group by 1
      ) x
     where i.id = x.item_id;
  end if;

  delete from retail.orders where id = p_order;
end $$;

revoke all on function retail.delete_order(uuid) from public, anon;
grant execute on function retail.delete_order(uuid) to authenticated;
