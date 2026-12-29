-- ============================================================================
-- RX orders saved to a batch, ready to send to the lab on one WhatsApp message.
--
-- The shop saves each RX order to the batch as it is written up; when the batch
-- is complete it is sent in one message. A batch is one shared list for the
-- whole shop team, so every signed-in staff member sees the same saved orders.
--
-- Each order is saved at most once (its id is the primary key). Sending the
-- batch does not record anything here: the staff clear it once sent. Removing
-- an order from the batch, or deleting the order, leaves no history behind.
--
-- Rows are never edited, so there is no update policy.
-- ============================================================================

create table public.rx_batch_orders (
  order_id  uuid primary key references public.orders (id) on delete cascade,
  added_by  uuid references auth.users (id) on delete set null,
  added_at  timestamptz not null default now()
);

alter table public.rx_batch_orders enable row level security;

create policy read   on public.rx_batch_orders for select to authenticated using (true);
create policy add    on public.rx_batch_orders for insert to authenticated
  with check (added_by = auth.uid());
create policy remove on public.rx_batch_orders for delete to authenticated using (true);

grant select, insert, delete on public.rx_batch_orders to authenticated;
