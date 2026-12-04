-- ============================================================================
-- Retail app: edit the prescription on an existing order
--
-- Staff can change the prescription source, the eye values and the names on
-- the prescription after the order is saved. Orders are written through this
-- function, because the authenticated role has no direct UPDATE on orders.
-- Run after 0001 to 0004.
-- ============================================================================

create or replace function retail.update_order_rx(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform retail.require_staff();

  update retail.orders
     set rx_source = coalesce(p ->> 'rx_source', rx_source),
         rx = case when p ->> 'rx_source' = 'none' then null
                   else nullif(p -> 'rx', 'null'::jsonb) end,
         prescribed_by = nullif(trim(p ->> 'prescribed_by'), ''),
         checked_by = nullif(trim(p ->> 'checked_by'), '')
   where id = (p ->> 'order_id')::uuid;

  if not found then
    raise exception 'That order was not found.';
  end if;
end $$;

revoke all on function retail.update_order_rx(jsonb) from public, anon;
grant execute on function retail.update_order_rx(jsonb) to authenticated;
