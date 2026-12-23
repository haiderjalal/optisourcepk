-- ============================================================================
-- Back-office search: trigram indexes for the name searches.
--
-- The customer, product and RX searches match "%text%" anywhere in a name.
-- A normal index cannot serve that pattern, so each search scanned the whole
-- table. A trigram (pg_trgm) index serves it directly.
--
-- Run after 0055.
-- ============================================================================

create extension if not exists pg_trgm;

create index if not exists customers_shop_name_trgm
  on public.customers using gin (shop_name gin_trgm_ops);
create index if not exists customers_customer_name_trgm
  on public.customers using gin (customer_name gin_trgm_ops);
create index if not exists products_name_trgm
  on public.products using gin (name gin_trgm_ops);
create index if not exists orders_patient_name_trgm
  on public.orders using gin (patient_name gin_trgm_ops);
create index if not exists orders_lab_order_no_trgm
  on public.orders using gin (lab_order_no gin_trgm_ops);
