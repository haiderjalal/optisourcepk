-- ============================================================================
-- Retail optical shop: database schema, kept apart from wholesale (/shop)
--
-- What this creates
--   Schema `retail` with a copy of the wholesale tables, enums, sequences,
--   constraints, indexes, triggers, row level security, views and functions,
--   as they stand after supabase/migrations/0001 to 0052. Nothing in `public`
--   is read, changed or dropped.
--
-- Before you run it
--   - Use a Supabase project with no retail data yet (a new project or a dev
--     project). Run this whole file once in the SQL editor. It is one
--     transaction: if anything fails, nothing is kept.
--   - Needs PostgreSQL 15 or newer (UNIQUE NULLS NOT DISTINCT).
--   - Re-running it fails at `create schema retail` and changes nothing.
--
-- After you run it
--   - Project settings > Data API > Exposed schemas: add `retail`. Until you
--     do, the API will not serve these tables to the app.
--   - Only the invoice counter is seeded (counters.invoice_no = 1). No other
--     data is copied.
--
-- Deliberate differences from the wholesale migrations
--   - anon has no privileges on any retail object. The wholesale migrations
--     revoke anon from tables and functions but leave sequence access open.
--   - TRUNCATE, REFERENCES, TRIGGER and MAINTAIN are not granted to
--     authenticated or service_role. TRUNCATE bypasses RLS, so granting it
--     would let a logged-in user empty an append-only ledger.
--   - Function bodies refer to `retail.` and use search_path 'retail', not public.
--
-- Maintenance
--   This file is a snapshot made by replaying the wholesale migration chain and
--   reading back the resulting catalog. Do not hand-edit it. The generator is
--   not in the repo yet; see docs/retail-plan.md before regenerating.
-- ============================================================================

begin;

create schema retail;
revoke all on schema retail from public, anon;
grant usage on schema retail to authenticated, service_role;
create type retail.ledger_entry_type as enum ('invoice', 'payment', 'adjustment');
create type retail.order_priority as enum ('normal', 'urgent');
create type retail.order_status as enum ('created', 'dispatched', 'delivered', 'cancelled');
create type retail.payment_method as enum ('cash', 'bank_transfer', 'cheque', 'easypaisa', 'jazzcash', 'other');
create type retail.stock_reason as enum ('purchase', 'sale', 'return', 'adjustment', 'void');

create sequence retail.order_no_seq as bigint start with 1001 increment by 1;
create sequence retail.return_no_seq as bigint start with 1 increment by 1;
create sequence retail.rx_no_seq as bigint start with 1 increment by 1;

create table retail.counters (
  name text not null,
  next_value bigint not null
);
create table retail.customers (
  id uuid default gen_random_uuid() not null,
  customer_name text not null,
  shop_name text not null,
  area text not null,
  address text not null,
  phone text not null,
  phone_alt text,
  ntn text,
  strn text,
  default_discount_pct numeric(5,2) default 0 not null,
  opening_balance numeric(12,2) default 0 not null,
  opening_balance_date date default ((now() AT TIME ZONE 'Asia/Karachi'::text))::date not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  deleted_at timestamp with time zone
);
create table retail.daily_stock_entries (
  id uuid default gen_random_uuid() not null,
  product_id uuid not null,
  product_name text not null,
  unit text not null,
  entry_date date default ((now() AT TIME ZONE 'Asia/Karachi'::text))::date not null,
  opening_qty integer default 0 not null,
  received_qty integer default 0 not null,
  outgoing_qty integer default 0 not null,
  closing_qty integer generated always as (((opening_qty + received_qty) - outgoing_qty)) stored,
  note text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);
create table retail.daily_stock_postings (
  id uuid default gen_random_uuid() not null,
  order_id uuid not null,
  entry_id uuid not null,
  qty integer not null,
  created_at timestamp with time zone default now() not null,
  auto_received integer default 0 not null
);
create table retail.expenses (
  id uuid default gen_random_uuid() not null,
  expense_date date default ((now() AT TIME ZONE 'Asia/Karachi'::text))::date not null,
  item text not null,
  amount numeric(12,2) not null,
  note text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  deleted_at timestamp with time zone
);
create table retail.ledger_entries (
  id uuid default gen_random_uuid() not null,
  customer_id uuid not null,
  entry_date date default ((now() AT TIME ZONE 'Asia/Karachi'::text))::date not null,
  entry_type retail.ledger_entry_type not null,
  amount numeric(12,2) not null,
  order_id uuid,
  payment_method retail.payment_method,
  reference text,
  memo text,
  created_at timestamp with time zone default now() not null,
  return_id uuid
);
create table retail.order_lines (
  id uuid default gen_random_uuid() not null,
  order_id uuid not null,
  line_no integer not null,
  order_ref text,
  product_id uuid not null,
  product_name text not null,
  unit text default 'pcs'::text not null,
  eye text,
  sph numeric(5,2),
  cyl numeric(5,2),
  ax integer,
  add_power numeric(4,2),
  unit_price numeric(12,2) not null,
  discount_pct numeric(5,2) default 0 not null,
  quantity integer not null,
  line_gross numeric(12,2) generated always as (round((unit_price * (quantity)::numeric), 2)) stored,
  line_discount numeric(12,2) generated always as (round((((unit_price * (quantity)::numeric) * discount_pct) / (100)::numeric), 2)) stored,
  line_total numeric(12,2) generated always as ((round((unit_price * (quantity)::numeric), 2) - round((((unit_price * (quantity)::numeric) * discount_pct) / (100)::numeric), 2))) stored,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  unit_cost numeric(12,2),
  supplier_id uuid,
  rx_status text,
  received_at timestamp with time zone,
  rx_dia text,
  rx_base text,
  rx_fitting_height text,
  rx_prism text,
  rx_ipd text,
  stock_source text default 'normal'::text not null,
  patient_name text
);
create table retail.orders (
  id uuid default gen_random_uuid() not null,
  order_no bigint default nextval('retail.order_no_seq'::regclass) not null,
  external_order_ref text,
  priority retail.order_priority default 'normal'::retail.order_priority not null,
  bill_to_customer_id uuid not null,
  order_by_name text,
  deliver_to_name text,
  deliver_to_address text,
  deliver_to_area text,
  deliver_to_phone text,
  bill_to_name text,
  bill_to_shop text,
  bill_to_address text,
  bill_to_phone text,
  bill_to_ntn text,
  bill_to_strn text,
  courier_name text,
  tracking_no text,
  status retail.order_status default 'created'::retail.order_status not null,
  dispatched_at timestamp with time zone,
  delivered_at timestamp with time zone,
  delivered_by text,
  delivery_note text,
  issued_at timestamp with time zone,
  invoice_no bigint,
  order_qty integer,
  lens_qty integer,
  invoice_amount numeric(12,2),
  discount_amount numeric(12,2),
  freight_charge numeric(12,2) default 0 not null,
  net_amount numeric(12,2),
  gst_rate numeric(5,2) default 0 not null,
  gst_amount numeric(12,2),
  additional_tax_rate numeric(5,2) default 0 not null,
  additional_tax_amount numeric(12,2),
  amount_incl_tax numeric(12,2),
  voided_at timestamp with time zone,
  void_reason text,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  previous_balance numeric(12,2),
  closing_balance numeric(12,2),
  is_rx boolean default false not null,
  rx_no bigint,
  patient_name text,
  rx_lens_type text,
  rx_tint_reason text,
  frame_material text,
  frame_type text,
  rx_stage text,
  rx_sent_at timestamp with time zone,
  rx_back_at timestamp with time zone,
  billed_in uuid,
  combines_rx boolean default false not null,
  lab_order_no text,
  is_daily boolean default false not null,
  reserved_invoice_no bigint,
  reserved_issued_at timestamp with time zone,
  combines_orders boolean default false not null,
  rx_on_hold boolean default false not null,
  rx_coating text
);
create table retail.products (
  id uuid default gen_random_uuid() not null,
  sku text,
  name text not null,
  category text not null,
  unit text default 'pcs'::text not null,
  list_price numeric(12,2) default 0 not null,
  tracks_power boolean default false not null,
  tracks_stock boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  deleted_at timestamp with time zone,
  purchase_price numeric(12,2) default 0 not null,
  tracks_cyl boolean default false not null,
  tracks_add boolean default false not null,
  tracks_eye boolean default false not null,
  sph_min numeric(5,2),
  sph_max numeric(5,2),
  sph_step numeric(4,2) default 0.25,
  cyl_min numeric(5,2),
  cyl_max numeric(5,2),
  cyl_step numeric(4,2) default 0.25,
  add_min numeric(4,2),
  add_max numeric(4,2),
  add_step numeric(4,2) default 0.25,
  axis_min integer,
  axis_max integer,
  axis_step integer,
  eyes text,
  alert_qty integer,
  lens_sign text,
  is_rx boolean default false not null
);
create table retail.purchase_invoice_lines (
  id uuid default gen_random_uuid() not null,
  purchase_invoice_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  sph numeric(5,2),
  cyl numeric(5,2),
  add_power numeric(4,2),
  eye text,
  quantity integer not null,
  unit_cost numeric(12,2) default 0 not null,
  line_total numeric(12,2) generated always as (((quantity)::numeric * unit_cost)) stored,
  created_at timestamp with time zone default now() not null
);
create table retail.purchase_invoices (
  id uuid default gen_random_uuid() not null,
  supplier_id uuid not null,
  invoice_no text not null,
  invoice_date date default ((now() AT TIME ZONE 'Asia/Karachi'::text))::date not null,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);
create table retail.sales_return_lines (
  id uuid default gen_random_uuid() not null,
  return_id uuid not null,
  order_line_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  unit text not null,
  eye text,
  sph numeric(5,2),
  cyl numeric(5,2),
  ax integer,
  add_power numeric(4,2),
  quantity integer not null,
  unit_price numeric(12,2) not null,
  amount numeric(12,2) not null,
  stock_source text default 'normal'::text not null,
  bin_id uuid,
  daily_entry_id uuid
);
create table retail.sales_returns (
  id uuid default gen_random_uuid() not null,
  return_no bigint default nextval('retail.return_no_seq'::regclass) not null,
  order_id uuid not null,
  customer_id uuid not null,
  returned_at timestamp with time zone default now() not null,
  amount numeric(12,2) not null,
  note text,
  created_at timestamp with time zone default now() not null
);
create table retail.stock_bins (
  id uuid default gen_random_uuid() not null,
  product_id uuid not null,
  tracks_power boolean not null,
  sph numeric(5,2),
  qty_on_hand integer default 0 not null,
  reorder_level integer default 0 not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  cyl numeric(5,2),
  add_power numeric(4,2),
  eye text
);
create table retail.stock_movements (
  id uuid default gen_random_uuid() not null,
  bin_id uuid not null,
  delta integer not null,
  reason retail.stock_reason not null,
  order_id uuid,
  note text,
  created_at timestamp with time zone default now() not null,
  purchase_invoice_id uuid,
  return_id uuid
);
create table retail.suppliers (
  id uuid default gen_random_uuid() not null,
  name text not null,
  phone text,
  city text,
  address text,
  notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  deleted_at timestamp with time zone
);
create table retail.trash (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  label text not null,
  payload jsonb not null,
  deleted_at timestamp with time zone default now() not null
);

alter table retail.counters add constraint counters_pkey PRIMARY KEY (name);
alter table retail.customers add constraint customers_pkey PRIMARY KEY (id);
alter table retail.daily_stock_entries add constraint daily_stock_entries_pkey PRIMARY KEY (id);
alter table retail.daily_stock_postings add constraint daily_stock_postings_pkey PRIMARY KEY (id);
alter table retail.expenses add constraint expenses_pkey PRIMARY KEY (id);
alter table retail.ledger_entries add constraint ledger_entries_pkey PRIMARY KEY (id);
alter table retail.order_lines add constraint order_lines_pkey PRIMARY KEY (id);
alter table retail.orders add constraint orders_pkey PRIMARY KEY (id);
alter table retail.products add constraint products_pkey PRIMARY KEY (id);
alter table retail.purchase_invoice_lines add constraint purchase_invoice_lines_pkey PRIMARY KEY (id);
alter table retail.purchase_invoices add constraint purchase_invoices_pkey PRIMARY KEY (id);
alter table retail.sales_return_lines add constraint sales_return_lines_pkey PRIMARY KEY (id);
alter table retail.sales_returns add constraint sales_returns_pkey PRIMARY KEY (id);
alter table retail.stock_bins add constraint stock_bins_pkey PRIMARY KEY (id);
alter table retail.stock_movements add constraint stock_movements_pkey PRIMARY KEY (id);
alter table retail.suppliers add constraint suppliers_pkey PRIMARY KEY (id);
alter table retail.trash add constraint trash_pkey PRIMARY KEY (id);
alter table retail.daily_stock_entries add constraint daily_stock_one_item_per_day UNIQUE (product_id, entry_date);
alter table retail.order_lines add constraint order_lines_no_uq UNIQUE (order_id, line_no);
alter table retail.orders add constraint orders_invoice_no_key UNIQUE (invoice_no);
alter table retail.orders add constraint orders_order_no_key UNIQUE (order_no);
alter table retail.orders add constraint orders_rx_no_key UNIQUE (rx_no);
alter table retail.products add constraint products_id_power_uq UNIQUE (id, tracks_power);
alter table retail.products add constraint products_sku_key UNIQUE (sku);
alter table retail.sales_returns add constraint sales_returns_return_no_key UNIQUE (return_no);
alter table retail.stock_bins add constraint stock_bins_key_uq UNIQUE NULLS NOT DISTINCT (product_id, sph, cyl, add_power, eye);
alter table retail.counters add constraint counters_next_value_check CHECK ((next_value > 0));
alter table retail.customers add constraint customers_address_check CHECK ((btrim(address) <> ''::text));
alter table retail.customers add constraint customers_area_check CHECK ((btrim(area) <> ''::text));
alter table retail.customers add constraint customers_customer_name_check CHECK ((btrim(customer_name) <> ''::text));
alter table retail.customers add constraint customers_default_discount_pct_check CHECK (((default_discount_pct >= (0)::numeric) AND (default_discount_pct <= (100)::numeric)));
alter table retail.customers add constraint customers_phone_check CHECK ((btrim(phone) <> ''::text));
alter table retail.customers add constraint customers_shop_name_check CHECK ((btrim(shop_name) <> ''::text));
alter table retail.daily_stock_entries add constraint daily_stock_entries_note_check CHECK (((note IS NULL) OR (char_length(note) <= 400)));
alter table retail.daily_stock_entries add constraint daily_stock_entries_opening_qty_check CHECK ((opening_qty >= 0));
alter table retail.daily_stock_entries add constraint daily_stock_entries_outgoing_qty_check CHECK ((outgoing_qty >= 0));
alter table retail.daily_stock_entries add constraint daily_stock_entries_product_name_check CHECK ((btrim(product_name) <> ''::text));
alter table retail.daily_stock_entries add constraint daily_stock_entries_received_qty_check CHECK ((received_qty >= 0));
alter table retail.daily_stock_entries add constraint daily_stock_entries_unit_check CHECK ((btrim(unit) <> ''::text));
alter table retail.daily_stock_entries add constraint daily_stock_nonnegative_closing CHECK ((((opening_qty + received_qty) - outgoing_qty) >= 0));
alter table retail.daily_stock_postings add constraint daily_stock_postings_auto_received_check CHECK ((auto_received >= 0));
alter table retail.daily_stock_postings add constraint daily_stock_postings_qty_check CHECK ((qty > 0));
alter table retail.expenses add constraint expenses_amount_check CHECK ((amount > (0)::numeric));
alter table retail.expenses add constraint expenses_item_check CHECK (((btrim(item) <> ''::text) AND (length(item) <= 120)));
alter table retail.expenses add constraint expenses_note_check CHECK (((note IS NULL) OR (length(note) <= 400)));
alter table retail.ledger_entries add constraint ledger_entries_amount_check CHECK ((amount <> (0)::numeric));
alter table retail.ledger_entries add constraint ledger_invoice_has_order CHECK (((entry_type <> 'invoice'::retail.ledger_entry_type) OR (order_id IS NOT NULL)));
alter table retail.ledger_entries add constraint ledger_method_only_on_payment CHECK (((payment_method IS NULL) OR (entry_type = 'payment'::retail.ledger_entry_type)));
alter table retail.ledger_entries add constraint ledger_sign CHECK ((((entry_type = 'invoice'::retail.ledger_entry_type) AND (amount > (0)::numeric)) OR ((entry_type = 'payment'::retail.ledger_entry_type) AND (amount < (0)::numeric)) OR (entry_type = 'adjustment'::retail.ledger_entry_type)));
alter table retail.order_lines add constraint order_lines_add_step CHECK (((add_power IS NULL) OR (((add_power >= (0)::numeric) AND (add_power <= (6)::numeric)) AND (mod(add_power, 0.25) = (0)::numeric))));
alter table retail.order_lines add constraint order_lines_ax_needs_cyl CHECK (((ax IS NULL) OR (cyl IS NOT NULL)));
alter table retail.order_lines add constraint order_lines_ax_range CHECK (((ax IS NULL) OR ((ax >= 0) AND (ax <= 180))));
alter table retail.order_lines add constraint order_lines_cyl_step CHECK (((cyl IS NULL) OR (((cyl >= ('-12'::integer)::numeric) AND (cyl <= (12)::numeric)) AND (mod(cyl, 0.25) = (0)::numeric))));
alter table retail.order_lines add constraint order_lines_discount_pct_check CHECK (((discount_pct >= (0)::numeric) AND (discount_pct <= (100)::numeric)));
alter table retail.order_lines add constraint order_lines_eye_check CHECK ((eye = ANY (ARRAY['R'::text, 'L'::text])));
alter table retail.order_lines add constraint order_lines_line_no_check CHECK ((line_no > 0));
alter table retail.order_lines add constraint order_lines_patient_name_length CHECK (((patient_name IS NULL) OR (length(patient_name) <= 120)));
alter table retail.order_lines add constraint order_lines_product_name_check CHECK ((btrim(product_name) <> ''::text));
alter table retail.order_lines add constraint order_lines_quantity_check CHECK ((quantity > 0));
alter table retail.order_lines add constraint order_lines_received_pair CHECK ((((rx_status = 'received'::text) = (received_at IS NOT NULL)) OR (rx_status IS NULL)));
alter table retail.order_lines add constraint order_lines_rx_fitting_length CHECK (((COALESCE(length(rx_dia), 0) <= 20) AND (COALESCE(length(rx_base), 0) <= 20) AND (COALESCE(length(rx_fitting_height), 0) <= 20) AND (COALESCE(length(rx_prism), 0) <= 20) AND (COALESCE(length(rx_ipd), 0) <= 20)));
alter table retail.order_lines add constraint order_lines_rx_status_valid CHECK ((rx_status = ANY (ARRAY['ordered'::text, 'received'::text])));
alter table retail.order_lines add constraint order_lines_sph_step CHECK (((sph IS NULL) OR (((sph >= ('-30'::integer)::numeric) AND (sph <= (30)::numeric)) AND (mod(sph, 0.25) = (0)::numeric))));
alter table retail.order_lines add constraint order_lines_stock_source_valid CHECK ((stock_source = ANY (ARRAY['normal'::text, 'daily'::text])));
alter table retail.order_lines add constraint order_lines_unit_cost_valid CHECK (((unit_cost IS NULL) OR (unit_cost >= (0)::numeric)));
alter table retail.order_lines add constraint order_lines_unit_price_check CHECK ((unit_price >= (0)::numeric));
alter table retail.orders add constraint orders_additional_tax_rate_check CHECK (((additional_tax_rate >= (0)::numeric) AND (additional_tax_rate <= (100)::numeric)));
alter table retail.orders add constraint orders_delivered_pair CHECK (((status <> 'delivered'::retail.order_status) OR (delivered_at IS NOT NULL)));
alter table retail.orders add constraint orders_dispatched_pair CHECK (((dispatched_at IS NOT NULL) OR (status <> ALL (ARRAY['dispatched'::retail.order_status, 'delivered'::retail.order_status]))));
alter table retail.orders add constraint orders_frame_material_valid CHECK ((frame_material = ANY (ARRAY['plastic'::text, 'metal'::text])));
alter table retail.orders add constraint orders_frame_type_valid CHECK ((frame_type = ANY (ARRAY['rimmed'::text, 'half'::text, 'rimless'::text])));
alter table retail.orders add constraint orders_freight_charge_check CHECK ((freight_charge >= (0)::numeric));
alter table retail.orders add constraint orders_gross_identity CHECK (((issued_at IS NULL) OR (amount_incl_tax = ((net_amount + gst_amount) + additional_tax_amount))));
alter table retail.orders add constraint orders_gst_rate_check CHECK (((gst_rate >= (0)::numeric) AND (gst_rate <= (100)::numeric)));
alter table retail.orders add constraint orders_invoice_before_dispatch CHECK (((status = ANY (ARRAY['created'::retail.order_status, 'cancelled'::retail.order_status])) OR (issued_at IS NOT NULL)));
alter table retail.orders add constraint orders_issue_pair CHECK (((issued_at IS NULL) = (invoice_no IS NULL)));
alter table retail.orders add constraint orders_issued_totals CHECK (((issued_at IS NULL) OR ((order_qty IS NOT NULL) AND (lens_qty IS NOT NULL) AND (invoice_amount IS NOT NULL) AND (discount_amount IS NOT NULL) AND (net_amount IS NOT NULL) AND (gst_amount IS NOT NULL) AND (additional_tax_amount IS NOT NULL) AND (amount_incl_tax IS NOT NULL))));
alter table retail.orders add constraint orders_net_identity CHECK (((issued_at IS NULL) OR (net_amount = ((invoice_amount - discount_amount) + freight_charge))));
alter table retail.orders add constraint orders_patient_length CHECK (((patient_name IS NULL) OR (length(patient_name) <= 120)));
alter table retail.orders add constraint orders_rx_coating_check CHECK (((rx_coating IS NULL) OR ((length(rx_coating) >= 1) AND (length(rx_coating) <= 80))));
alter table retail.orders add constraint orders_rx_fields_only_rx CHECK ((is_rx OR ((rx_no IS NULL) AND (rx_stage IS NULL))));
alter table retail.orders add constraint orders_rx_lens_type_valid CHECK ((rx_lens_type = ANY (ARRAY['sv'::text, 'kry'::text, 'nv'::text, 'dbf'::text, 'prog'::text, 'blended'::text])));
alter table retail.orders add constraint orders_rx_on_hold_only_rx CHECK ((is_rx OR (NOT rx_on_hold)));
alter table retail.orders add constraint orders_rx_stage_valid CHECK ((rx_stage = ANY (ARRAY['booked'::text, 'sent'::text, 'back'::text])));
alter table retail.orders add constraint orders_tint_reason_length CHECK (((rx_tint_reason IS NULL) OR (length(rx_tint_reason) <= 400)));
alter table retail.orders add constraint orders_void_needs_issue CHECK (((voided_at IS NULL) OR (issued_at IS NOT NULL)));
alter table retail.products add constraint products_add_range CHECK ((((add_min IS NULL) OR (add_max IS NULL) OR (add_min <= add_max)) AND ((add_step IS NULL) OR (add_step > (0)::numeric))));
alter table retail.products add constraint products_alert_qty_check CHECK (((alert_qty IS NULL) OR (alert_qty >= 0)));
alter table retail.products add constraint products_axis_range CHECK ((((axis_min IS NULL) OR ((axis_min >= 0) AND (axis_min <= 180))) AND ((axis_max IS NULL) OR ((axis_max >= 0) AND (axis_max <= 180))) AND ((axis_min IS NULL) OR (axis_max IS NULL) OR (axis_min <= axis_max)) AND ((axis_step IS NULL) OR (axis_step > 0))));
alter table retail.products add constraint products_category_check CHECK ((category = ANY (ARRAY['lenses'::text, 'frames'::text, 'accessories'::text, 'lab-supplies'::text, 'frame-parts-tools'::text, 'optometric'::text, 'services'::text])));
alter table retail.products add constraint products_cyl_range CHECK ((((cyl_min IS NULL) OR (cyl_max IS NULL) OR (cyl_min <= cyl_max)) AND ((cyl_step IS NULL) OR (cyl_step > (0)::numeric))));
alter table retail.products add constraint products_dimensions_need_stock CHECK (((NOT (tracks_power OR tracks_cyl OR tracks_add OR tracks_eye)) OR tracks_stock));
alter table retail.products add constraint products_eyes_valid CHECK (((eyes IS NULL) OR (eyes = ANY (ARRAY['both'::text, 'R'::text, 'L'::text]))));
alter table retail.products add constraint products_lens_sign_check CHECK (((lens_sign IS NULL) OR (lens_sign = ANY (ARRAY['plus'::text, 'minus'::text]))));
alter table retail.products add constraint products_list_price_check CHECK ((list_price >= (0)::numeric));
alter table retail.products add constraint products_name_check CHECK ((btrim(name) <> ''::text));
alter table retail.products add constraint products_power_needs_stock CHECK (((NOT tracks_power) OR tracks_stock));
alter table retail.products add constraint products_purchase_price_check CHECK ((purchase_price >= (0)::numeric));
alter table retail.products add constraint products_rx_no_stock CHECK (((NOT is_rx) OR (NOT tracks_stock)));
alter table retail.products add constraint products_sku_check CHECK ((btrim(sku) <> ''::text));
alter table retail.products add constraint products_sph_range CHECK ((((sph_min IS NULL) OR (sph_max IS NULL) OR (sph_min <= sph_max)) AND ((sph_step IS NULL) OR (sph_step > (0)::numeric))));
alter table retail.purchase_invoice_lines add constraint purchase_invoice_lines_eye_check CHECK (((eye IS NULL) OR (eye = ANY (ARRAY['R'::text, 'L'::text]))));
alter table retail.purchase_invoice_lines add constraint purchase_invoice_lines_quantity_check CHECK ((quantity > 0));
alter table retail.purchase_invoice_lines add constraint purchase_invoice_lines_unit_cost_check CHECK ((unit_cost >= (0)::numeric));
alter table retail.purchase_invoices add constraint purchase_invoices_invoice_no_check CHECK ((btrim(invoice_no) <> ''::text));
alter table retail.sales_return_lines add constraint sales_return_lines_quantity_check CHECK ((quantity > 0));
alter table retail.sales_returns add constraint sales_returns_amount_check CHECK ((amount >= (0)::numeric));
alter table retail.sales_returns add constraint sales_returns_note_check CHECK (((note IS NULL) OR (char_length(note) <= 400)));
alter table retail.stock_bins add constraint stock_bins_add_step CHECK (((add_power IS NULL) OR (((add_power >= (0)::numeric) AND (add_power <= (6)::numeric)) AND (mod(add_power, 0.25) = (0)::numeric))));
alter table retail.stock_bins add constraint stock_bins_cyl_step CHECK (((cyl IS NULL) OR (((cyl >= ('-12'::integer)::numeric) AND (cyl <= (12)::numeric)) AND (mod(cyl, 0.25) = (0)::numeric))));
alter table retail.stock_bins add constraint stock_bins_eye_valid CHECK (((eye IS NULL) OR (eye = ANY (ARRAY['R'::text, 'L'::text]))));
alter table retail.stock_bins add constraint stock_bins_qty_on_hand_check CHECK ((qty_on_hand >= 0));
alter table retail.stock_bins add constraint stock_bins_reorder_level_check CHECK ((reorder_level >= 0));
alter table retail.stock_bins add constraint stock_bins_sph_matches_product CHECK ((tracks_power = (sph IS NOT NULL)));
alter table retail.stock_bins add constraint stock_bins_sph_step CHECK (((sph IS NULL) OR (((sph >= ('-30'::integer)::numeric) AND (sph <= (30)::numeric)) AND (mod(sph, 0.25) = (0)::numeric))));
alter table retail.stock_movements add constraint stock_movements_delta_check CHECK ((delta <> 0));
alter table retail.suppliers add constraint suppliers_name_check CHECK ((btrim(name) <> ''::text));
alter table retail.trash add constraint trash_kind_check CHECK ((kind = ANY (ARRAY['order'::text, 'stock_movement'::text, 'ledger_entry'::text])));
alter table retail.daily_stock_entries add constraint daily_stock_entries_product_id_fkey FOREIGN KEY (product_id) REFERENCES retail.products(id) ON DELETE RESTRICT;
alter table retail.daily_stock_postings add constraint daily_stock_postings_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES retail.daily_stock_entries(id) ON DELETE RESTRICT;
alter table retail.daily_stock_postings add constraint daily_stock_postings_order_id_fkey FOREIGN KEY (order_id) REFERENCES retail.orders(id) ON DELETE CASCADE;
alter table retail.ledger_entries add constraint ledger_entries_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES retail.customers(id) ON DELETE RESTRICT;
alter table retail.ledger_entries add constraint ledger_entries_order_id_fkey FOREIGN KEY (order_id) REFERENCES retail.orders(id) ON DELETE RESTRICT;
alter table retail.ledger_entries add constraint ledger_entries_return_id_fkey FOREIGN KEY (return_id) REFERENCES retail.sales_returns(id) ON DELETE RESTRICT;
alter table retail.order_lines add constraint order_lines_order_id_fkey FOREIGN KEY (order_id) REFERENCES retail.orders(id) ON DELETE CASCADE;
alter table retail.order_lines add constraint order_lines_product_id_fkey FOREIGN KEY (product_id) REFERENCES retail.products(id) ON DELETE RESTRICT;
alter table retail.order_lines add constraint order_lines_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES retail.suppliers(id) ON DELETE RESTRICT;
alter table retail.orders add constraint orders_bill_to_customer_id_fkey FOREIGN KEY (bill_to_customer_id) REFERENCES retail.customers(id) ON DELETE RESTRICT;
alter table retail.orders add constraint orders_billed_in_fkey FOREIGN KEY (billed_in) REFERENCES retail.orders(id) ON DELETE RESTRICT;
alter table retail.purchase_invoice_lines add constraint purchase_invoice_lines_product_id_fkey FOREIGN KEY (product_id) REFERENCES retail.products(id) ON DELETE RESTRICT;
alter table retail.purchase_invoice_lines add constraint purchase_invoice_lines_purchase_invoice_id_fkey FOREIGN KEY (purchase_invoice_id) REFERENCES retail.purchase_invoices(id) ON DELETE RESTRICT;
alter table retail.purchase_invoices add constraint purchase_invoices_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES retail.suppliers(id) ON DELETE RESTRICT;
alter table retail.sales_return_lines add constraint sales_return_lines_bin_id_fkey FOREIGN KEY (bin_id) REFERENCES retail.stock_bins(id) ON DELETE RESTRICT;
alter table retail.sales_return_lines add constraint sales_return_lines_daily_entry_id_fkey FOREIGN KEY (daily_entry_id) REFERENCES retail.daily_stock_entries(id) ON DELETE RESTRICT;
alter table retail.sales_return_lines add constraint sales_return_lines_order_line_id_fkey FOREIGN KEY (order_line_id) REFERENCES retail.order_lines(id) ON DELETE RESTRICT;
alter table retail.sales_return_lines add constraint sales_return_lines_product_id_fkey FOREIGN KEY (product_id) REFERENCES retail.products(id) ON DELETE RESTRICT;
alter table retail.sales_return_lines add constraint sales_return_lines_return_id_fkey FOREIGN KEY (return_id) REFERENCES retail.sales_returns(id) ON DELETE CASCADE;
alter table retail.sales_returns add constraint sales_returns_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES retail.customers(id) ON DELETE RESTRICT;
alter table retail.sales_returns add constraint sales_returns_order_id_fkey FOREIGN KEY (order_id) REFERENCES retail.orders(id) ON DELETE RESTRICT;
alter table retail.stock_bins add constraint stock_bins_product_fk FOREIGN KEY (product_id, tracks_power) REFERENCES retail.products(id, tracks_power) ON UPDATE CASCADE ON DELETE RESTRICT;
alter table retail.stock_movements add constraint stock_movements_bin_id_fkey FOREIGN KEY (bin_id) REFERENCES retail.stock_bins(id) ON DELETE RESTRICT;
alter table retail.stock_movements add constraint stock_movements_order_id_fkey FOREIGN KEY (order_id) REFERENCES retail.orders(id) ON DELETE RESTRICT;
alter table retail.stock_movements add constraint stock_movements_purchase_invoice_id_fkey FOREIGN KEY (purchase_invoice_id) REFERENCES retail.purchase_invoices(id) ON DELETE RESTRICT;
alter table retail.stock_movements add constraint stock_movements_return_id_fkey FOREIGN KEY (return_id) REFERENCES retail.sales_returns(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION retail.adjust_stock(p_product_id uuid, p_sph numeric, p_cyl numeric, p_add numeric, p_eye text, p_delta integer, p_reason retail.stock_reason DEFAULT 'adjustment'::retail.stock_reason, p_note text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  p      record;
  v_bin  uuid;
  v_qty  integer;
  v_cyl  numeric := nullif(p_cyl, 0);             -- zero cylinder means none
  v_add  numeric := nullif(p_add, 0);             -- zero addition means none
  v_eye  text    := nullif(btrim(coalesce(p_eye, '')), '');
begin
  if p_delta = 0 then raise exception 'Enter a quantity other than zero.'; end if;

  select * into p from products
   where id = p_product_id and tracks_stock and deleted_at is null;

  if not found then
    raise exception
      'Cannot hold stock of that product. It is either archived, or set up as a service rather than something you stock.'
      using errcode = 'restrict_violation';
  end if;

  if p_delta > 0 then
    insert into stock_bins (product_id, tracks_power, sph, cyl, add_power, eye, qty_on_hand)
    values (p.id, p.tracks_power,
            p_sph,                                -- 0.00 is plano: a real power, kept
            v_cyl, v_add, v_eye, p_delta)
    on conflict on constraint stock_bins_key_uq
      do update set qty_on_hand = stock_bins.qty_on_hand + p_delta, updated_at = now()
    returning id, qty_on_hand into v_bin, v_qty;
  else
    select id, qty_on_hand into v_bin, v_qty
      from stock_bins
     where product_id = p.id
       and sph       is not distinct from p_sph
       and cyl       is not distinct from v_cyl
       and add_power is not distinct from v_add
       and eye       is not distinct from v_eye
     for update;

    if v_bin is null then
      raise exception
        'There is no stock of % at that power to remove. Check the SPH, CYL, ADD and eye match what is on the shelf.',
        p.name
        using errcode = 'restrict_violation';
    end if;

    if v_qty + p_delta < 0 then
      raise exception
        'Only % % of % on hand at that power, so % cannot be removed.',
        v_qty, p.unit, p.name, -p_delta
        using errcode = 'restrict_violation';
    end if;

    update stock_bins
       set qty_on_hand = qty_on_hand + p_delta, updated_at = now()
     where id = v_bin
    returning qty_on_hand into v_qty;
  end if;

  insert into stock_movements (bin_id, delta, reason, note)
  values (v_bin, p_delta, p_reason, p_note);

  return v_qty;
end $function$;

CREATE OR REPLACE FUNCTION retail.delete_invoice(p_order_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare o retail.orders;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into o from retail.orders where id = p_order_id for update;
  if not found then return false; end if;
  if o.issued_at is null then
    raise exception 'That record is not an issued invoice.'
      using errcode = 'restrict_violation';
  end if;

  perform retail.reverse_invoice_posting(p_order_id);

  perform set_config('app.invoice_maintenance', 'on', true);
  update retail.orders set billed_in = null where billed_in = p_order_id;
  delete from retail.orders where id = p_order_id;
  return true;
end $function$;

CREATE OR REPLACE FUNCTION retail.delete_sales_return(p_return_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  ret retail.sales_returns;
  rl  record;
  v_have integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into ret from sales_returns where id = p_return_id for update;
  if not found then return false; end if;

  for rl in
    select * from sales_return_lines where return_id = ret.id order by id
  loop
    if rl.bin_id is not null then
      select qty_on_hand into v_have from stock_bins where id = rl.bin_id for update;
      if v_have < rl.quantity then
        raise exception
          'RET-% cannot be undone: % of the returned % has been sold again (% left on the shelf).',
          lpad(ret.return_no::text, 4, '0'), rl.quantity - v_have, rl.product_name, v_have
          using errcode = 'restrict_violation';
      end if;
      update stock_bins set qty_on_hand = qty_on_hand - rl.quantity, updated_at = now()
       where id = rl.bin_id;
      insert into stock_movements (bin_id, delta, reason, order_id, note)
      values (rl.bin_id, -rl.quantity, 'adjustment', ret.order_id,
              'Return RET-' || lpad(ret.return_no::text, 4, '0') || ' undone');
    elsif rl.daily_entry_id is not null then
      update daily_stock_entries set received_qty = received_qty - rl.quantity
       where id = rl.daily_entry_id
         and opening_qty + received_qty - outgoing_qty >= rl.quantity;
      if not found then
        raise exception
          'RET-% cannot be undone: the returned % has been used in the daily register since.',
          lpad(ret.return_no::text, 4, '0'), rl.product_name
          using errcode = 'restrict_violation';
      end if;
    end if;
  end loop;

  delete from ledger_entries where return_id = ret.id;
  delete from sales_returns where id = ret.id;  -- lines cascade
  return true;
end $function$;

CREATE OR REPLACE FUNCTION retail.freeze_issued_lines()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare
  v_order uuid;
  tracking text[] := array['unit_cost','supplier_id','rx_status','received_at','updated_at',
                           'line_gross','line_discount','line_total','patient_name'];
begin
  if current_setting('app.invoice_maintenance', true) = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  v_order := case when tg_op = 'DELETE' then old.order_id else new.order_id end;
  if exists (select 1 from retail.orders o
              where o.id = v_order and (o.issued_at is not null or o.billed_in is not null)) then
    if tg_op = 'UPDATE'
       and (to_jsonb(new) - tracking) is not distinct from (to_jsonb(old) - tracking) then
      return new;
    end if;
    raise exception 'Cannot change the lines of an invoiced order.'
      using errcode = 'restrict_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $function$;

CREATE OR REPLACE FUNCTION retail.freeze_issued_order()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare mutable text[] := array['status','dispatched_at','delivered_at','delivered_by',
                                'delivery_note','courier_name','tracking_no',
                                'voided_at','void_reason','notes','updated_at',
                                'rx_no','rx_stage','rx_sent_at','rx_back_at','billed_in'];
begin
  if current_setting('app.invoice_maintenance', true) = 'on' then return new; end if;
  if old.issued_at is null and old.billed_in is null then return new; end if;
  if old.is_rx then mutable := mutable || array['lab_order_no']; end if;
  if (to_jsonb(new) - mutable) is distinct from (to_jsonb(old) - mutable) then
    raise exception 'This order has been invoiced. Reopen the invoice before editing.'
      using errcode = 'restrict_violation';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION retail.guard_returned_invoice()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if exists (select 1 from retail.sales_returns r where r.order_id = old.id)
     and (tg_op = 'DELETE'
          or (old.issued_at is not null and new.issued_at is null)
          or (old.voided_at is null and new.voided_at is not null)) then
    raise exception
      'Invoice % has returns. Undo them on the Returns page before editing, voiding or deleting the invoice.',
      old.invoice_no
      using errcode = 'restrict_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $function$;

CREATE OR REPLACE FUNCTION retail.issue_invoice(p_order_id uuid, p_freight numeric DEFAULT 0, p_gst_rate numeric DEFAULT 0, p_additional_tax_rate numeric DEFAULT 0)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  o retail.orders; c retail.customers; r record;
  v_have integer; v_bin uuid; v_no bigint;
  v_gross numeric(12,2); v_disc numeric(12,2); v_net numeric(12,2);
  v_gst numeric(12,2); v_add numeric(12,2); v_incl numeric(12,2);
  v_oqty integer; v_lqty integer;
  v_prev numeric(12,2);
  v_desc text;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order % was not found.', p_order_id; end if;
  if o.issued_at is not null then
    raise exception 'Order % is already invoice %.', o.order_no, o.invoice_no; end if;
  if o.status = 'cancelled' then
    raise exception 'Order % is cancelled.', o.order_no; end if;
  if not exists (select 1 from order_lines where order_id = p_order_id) then
    raise exception 'Order % has no lines.', o.order_no; end if;
  if o.is_rx then
    raise exception 'RX orders are invoiced together, one invoice per shop: open RX orders and use Generate invoice under Ready to invoice.'
      using errcode = 'restrict_violation';
  end if;

  select * into c from customers where id = o.bill_to_customer_id;

  for r in
    select p.id as product_id, p.name as product_name, p.unit,
           l.sph,
           nullif(l.cyl, 0)       as cyl,
           nullif(l.add_power, 0) as add_power,
           l.eye,
           sum(l.quantity)::int as qty
      from order_lines l join products p on p.id = l.product_id
     where l.order_id = p_order_id and p.tracks_stock
       and l.rx_status is null
       and l.stock_source = 'normal'
     group by p.id, p.name, p.unit,
              l.sph, nullif(l.cyl, 0), nullif(l.add_power, 0), l.eye
     order by p.id, l.sph, nullif(l.cyl, 0), nullif(l.add_power, 0), l.eye
  loop
    v_bin := null;
    v_have := null;
    v_desc := concat_ws(' ',
      case when r.sph is null then null
           else format('SPH %s%s', case when r.sph > 0 then '+' else '' end,
                       trim(to_char(r.sph, 'FM990.00'))) end,
      case when r.cyl is null then null
           else format('CYL %s%s', case when r.cyl > 0 then '+' else '' end,
                       trim(to_char(r.cyl, 'FM990.00'))) end,
      case when r.add_power is null then null
           else format('ADD +%s', trim(to_char(r.add_power, 'FM990.00'))) end,
      case when r.eye is null then null else format('(%s)', r.eye) end);

    select b.id, b.qty_on_hand into v_bin, v_have
      from stock_bins b
     where b.product_id = r.product_id
       and b.sph       is not distinct from r.sph
       and b.cyl       is not distinct from r.cyl
       and b.add_power is not distinct from r.add_power
       and b.eye       is not distinct from r.eye
     for update;

    if v_bin is null and r.eye is not null then
      select b.id, b.qty_on_hand into v_bin, v_have
        from stock_bins b
       where b.product_id = r.product_id
         and b.sph       is not distinct from r.sph
         and b.cyl       is not distinct from r.cyl
         and b.add_power is not distinct from r.add_power
         and b.eye is null
       for update;
    end if;

    if v_bin is null then
      select b.id, b.qty_on_hand into v_bin, v_have
        from stock_bins b
       where b.product_id = r.product_id
         and b.sph is not distinct from r.sph
         and b.cyl is null and b.add_power is null and b.eye is null
       for update;
    end if;

    if v_bin is null then
      raise exception
        'No normal stock has been received for %. Open the product and receive some before invoicing.',
        r.product_name || case when v_desc = '' then '' else ' — ' || v_desc end
        using errcode = 'restrict_violation';
    end if;

    if v_have < r.qty then
      raise exception
        'Not enough normal stock of %: % % on hand, % needed.',
        r.product_name || case when v_desc = '' then '' else ' — ' || v_desc end,
        v_have, r.unit, r.qty
        using errcode = 'restrict_violation';
    end if;

    update stock_bins set qty_on_hand = qty_on_hand - r.qty, updated_at = now()
     where id = v_bin;
    insert into stock_movements (bin_id, delta, reason, order_id)
    values (v_bin, -r.qty, 'sale', p_order_id);
  end loop;

  if exists (
    select 1 from order_lines
     where order_id = p_order_id and stock_source = 'daily'
  ) then
    perform retail.post_daily_outgoing(p_order_id);
  end if;

  select coalesce(sum(l.line_gross), 0),
         coalesce(sum(l.line_discount), 0),
         greatest(count(distinct l.order_ref), 1),
         coalesce(sum(l.quantity) filter
           (where p.tracks_power or p.is_rx or l.rx_status is not null), 0)
    into v_gross, v_disc, v_oqty, v_lqty
    from order_lines l join products p on p.id = l.product_id
   where l.order_id = p_order_id;

  v_net  := v_gross - v_disc + coalesce(p_freight, 0);
  v_gst  := round(v_net * p_gst_rate / 100, 2);
  v_add  := round(v_net * p_additional_tax_rate / 100, 2);
  v_incl := v_net + v_gst + v_add;

  select cu.opening_balance + coalesce(sum(l.amount), 0)
    into v_prev
    from customers cu
    left join ledger_entries l on l.customer_id = cu.id
   where cu.id = o.bill_to_customer_id
   group by cu.opening_balance;
  v_prev := coalesce(v_prev, 0);

  -- An edited invoice keeps its number; only a new one draws the next.
  if o.reserved_invoice_no is not null then
    v_no := o.reserved_invoice_no;
  else
    update counters set next_value = next_value + 1
     where name = 'invoice_no' returning next_value - 1 into v_no;
  end if;

  update orders set
     issued_at = coalesce(o.reserved_issued_at, now()), invoice_no = v_no,
     reserved_invoice_no = null, reserved_issued_at = null,
     bill_to_name = c.customer_name, bill_to_shop = c.shop_name,
     bill_to_address = c.address,   bill_to_phone = c.phone,
     bill_to_ntn = c.ntn,           bill_to_strn = c.strn,
     order_qty = v_oqty, lens_qty = v_lqty,
     invoice_amount = v_gross, discount_amount = v_disc,
     freight_charge = coalesce(p_freight, 0), net_amount = v_net,
     gst_rate = p_gst_rate, gst_amount = v_gst,
     additional_tax_rate = p_additional_tax_rate, additional_tax_amount = v_add,
     amount_incl_tax = v_incl,
     previous_balance = v_prev,
     closing_balance  = v_prev + v_incl
   where id = p_order_id returning * into o;

  if v_incl <> 0 then
    insert into ledger_entries
      (customer_id, entry_date, entry_type, amount, order_id, memo)
    values
      (o.bill_to_customer_id,
       (o.issued_at at time zone 'Asia/Karachi')::date,
       'invoice', v_incl, o.id, 'Invoice ' || v_no);
  end if;

  return o;
end $function$;

CREATE OR REPLACE FUNCTION retail.issue_orders_invoice(p_customer_id uuid, p_order_ids uuid[], p_freight numeric DEFAULT 0, p_gst_rate numeric DEFAULT 0, p_additional_tax_rate numeric DEFAULT 0)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  v_ids     uuid[];
  v_list    text;
  v_daily   boolean;
  v_urgent  boolean;
  v_invoice uuid;
begin
  if p_order_ids is null or cardinality(p_order_ids) = 0 then
    raise exception 'Tick at least one order to invoice.'
      using errcode = 'restrict_violation';
  end if;

  -- Lock the chosen orders, in a fixed order so two clicks cannot deadlock.
  select array_agg(id order by order_no),
         string_agg(order_no::text, ', ' order by order_no),
         bool_and(is_daily),
         bool_or(priority = 'urgent')
    into v_ids, v_list, v_daily, v_urgent
    from (select id, order_no, is_daily, priority from orders
           where id = any(p_order_ids)
             and bill_to_customer_id = p_customer_id
             and not is_rx and not combines_rx and not combines_orders
             and issued_at is null and voided_at is null and billed_in is null
             and status <> 'cancelled'
           order by order_no
           for update) ready;

  if v_ids is null or cardinality(v_ids) <> cardinality(array(select distinct unnest(p_order_ids))) then
    raise exception 'Some of those orders are already invoiced, cancelled, or belong to another shop. Refresh the page and try again.'
      using errcode = 'restrict_violation';
  end if;

  if exists (select 1 from unnest(v_ids) i
              where not exists (select 1 from order_lines l where l.order_id = i)) then
    raise exception 'One of those orders has no lines. Add its items or leave it out.'
      using errcode = 'restrict_violation';
  end if;

  insert into orders (bill_to_customer_id, combines_orders, is_daily, priority, notes)
  values (p_customer_id, true, coalesce(v_daily, false),
          case when v_urgent then 'urgent'::order_priority else 'normal'::order_priority end,
          'Orders: ' || v_list)
  returning id into v_invoice;

  insert into order_lines (order_id, line_no, order_ref, product_id, product_name, unit,
                           eye, sph, cyl, ax, add_power, unit_price, discount_pct, quantity,
                           unit_cost, supplier_id, stock_source, patient_name)
  select v_invoice,
         row_number() over (order by o.order_no, l.line_no),
         coalesce(nullif(btrim(l.order_ref), ''), nullif(btrim(o.external_order_ref), ''),
                  o.order_no::text),
         l.product_id, l.product_name, l.unit,
         l.eye, l.sph, l.cyl, l.ax, l.add_power, l.unit_price, l.discount_pct, l.quantity,
         l.unit_cost, l.supplier_id, l.stock_source, l.patient_name
    from order_lines l join orders o on o.id = l.order_id
   where o.id = any(v_ids);

  update orders set billed_in = v_invoice where id = any(v_ids);

  -- Stock, daily register, totals, number and ledger: one transaction.
  return retail.issue_invoice(v_invoice, p_freight, p_gst_rate, p_additional_tax_rate);
end $function$;

CREATE OR REPLACE FUNCTION retail.issue_rx_invoice(p_customer_id uuid, p_freight numeric DEFAULT 0, p_gst_rate numeric DEFAULT 0, p_additional_tax_rate numeric DEFAULT 0)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  v_ids uuid[];
  v_unpriced bigint;
  v_invoice uuid;
  v_list text;
begin
  select array_agg(id order by rx_no), string_agg('RX-' || lpad(rx_no::text, 4, '0'), ', ' order by rx_no)
    into v_ids, v_list
    from (select id, rx_no from orders
           where bill_to_customer_id = p_customer_id and is_rx
             and issued_at is null and voided_at is null and billed_in is null
             and rx_stage = 'back'
           for update) ready;

  if v_ids is null then
    raise exception 'No RX orders for this shop are ready to invoice. An RX order is ready once it is back from the lab and priced.'
      using errcode = 'restrict_violation';
  end if;

  select min(o.rx_no) into v_unpriced
    from orders o join order_lines l on l.order_id = o.id
   where o.id = any(v_ids) and l.unit_price <= 0;
  if v_unpriced is not null then
    raise exception 'RX-% has no sale price yet. Enter its prices, then generate the invoice.',
      lpad(v_unpriced::text, 4, '0') using errcode = 'restrict_violation';
  end if;

  insert into orders (bill_to_customer_id, combines_rx, notes)
  values (p_customer_id, true, 'RX orders: ' || v_list)
  returning id into v_invoice;

  insert into order_lines (order_id, line_no, order_ref, product_id, product_name, unit,
                           eye, sph, cyl, ax, add_power, unit_price, discount_pct, quantity,
                           unit_cost, supplier_id, stock_source, rx_status, received_at,
                           rx_prism, rx_ipd, patient_name)
  select v_invoice,
         row_number() over (order by o.rx_no, l.line_no),
         concat_ws(' · ', nullif(btrim(o.external_order_ref), ''),
                   'RX-' || lpad(o.rx_no::text, 4, '0')),
         l.product_id, l.product_name, l.unit,
         l.eye, l.sph, l.cyl, l.ax, l.add_power, l.unit_price, l.discount_pct, l.quantity,
         l.unit_cost, l.supplier_id, l.stock_source,
         case when l.rx_status is null then null else 'received' end,
         case when l.rx_status is null then null else coalesce(l.received_at, now()) end,
         l.rx_prism, l.rx_ipd, o.patient_name
    from order_lines l join orders o on o.id = l.order_id
   where o.id = any(v_ids);

  update orders set billed_in = v_invoice where id = any(v_ids);

  return retail.issue_invoice(v_invoice, p_freight, p_gst_rate, p_additional_tax_rate);
end $function$;

CREATE OR REPLACE FUNCTION retail.number_rx_order()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.is_rx then
    if new.rx_no is null then new.rx_no := nextval('retail.rx_no_seq'); end if;
    if new.rx_stage is null then new.rx_stage := 'booked'; end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION retail.post_daily_outgoing(p_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  r record;
  e retail.daily_stock_entries;
  v_day date := (now() at time zone 'Asia/Karachi')::date;
  v_open integer;
  v_short integer;
begin
  for r in
    select l.product_id, max(l.product_name) as name, max(l.unit) as unit,
           sum(l.quantity)::int as qty
      from order_lines l
     where l.order_id = p_order_id and l.stock_source = 'daily'
     group by l.product_id
     order by l.product_id
  loop
    select * into e from daily_stock_entries
     where product_id = r.product_id and entry_date = v_day
     for update;

    if not found then
      select closing_qty into v_open from daily_stock_entries
       where product_id = r.product_id and entry_date < v_day
       order by entry_date desc limit 1;
      insert into daily_stock_entries
        (product_id, product_name, unit, entry_date, opening_qty)
      values (r.product_id, r.name, r.unit, v_day, coalesce(v_open, 0))
      returning * into e;
    end if;

    -- Use what the register already holds; record the rest as received.
    v_short := greatest(r.qty - (e.opening_qty + e.received_qty - e.outgoing_qty), 0);

    update daily_stock_entries
       set received_qty = received_qty + v_short,
           outgoing_qty = outgoing_qty + r.qty
     where id = e.id;
    insert into daily_stock_postings (order_id, entry_id, qty, auto_received)
    values (p_order_id, e.id, r.qty, v_short);
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION retail.purge_trash()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;
  delete from trash where deleted_at < now() - interval '7 days';
  get diagnostics v_count = row_count;
  delete from expenses where deleted_at < now() - interval '7 days';
  return v_count;
end $function$;

CREATE OR REPLACE FUNCTION retail.receive_powers(p_product_id uuid, p_entries jsonb, p_cyl numeric DEFAULT NULL::numeric, p_add numeric DEFAULT NULL::numeric, p_eye text DEFAULT NULL::text, p_alert integer DEFAULT NULL::integer, p_reason retail.stock_reason DEFAULT 'purchase'::retail.stock_reason, p_note text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  p record;
  e jsonb;
  v_sph numeric;
  v_cyl numeric;
  v_add numeric;
  v_qty integer;
  v_bin uuid;
  v_count integer := 0;
  v_limit constant integer := 5000;
begin
  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Expected a list of powers and quantities.';
  end if;

  select * into p from products
   where id = p_product_id and tracks_stock and deleted_at is null;

  if not found then
    raise exception
      'Cannot hold stock of that product. It is either archived, or set up as a service.'
      using errcode = 'restrict_violation';
  end if;

  for e in select * from jsonb_array_elements(p_entries)
  loop
    v_qty := coalesce((e->>'qty')::integer, 0);
    continue when v_qty = 0;

    v_count := v_count + 1;
    if v_count > v_limit then
      raise exception 'That is more than % entries in one go.', v_limit
        using errcode = 'restrict_violation';
    end if;

    -- A null anywhere is legitimate: it is the general bin for that axis.
    v_sph := case when e->>'sph' is null then null else (e->>'sph')::numeric end;

    -- The entry wins when it names a value; otherwise the batch value applies.
    v_cyl := case when e ? 'cyl' and e->>'cyl' is not null
                  then (e->>'cyl')::numeric else p_cyl end;
    v_add := case when e ? 'add' and e->>'add' is not null
                  then (e->>'add')::numeric else p_add end;

    insert into stock_bins
      (product_id, tracks_power, sph, cyl, add_power, eye, qty_on_hand, reorder_level)
    values (p.id, p.tracks_power, v_sph,
            nullif(v_cyl, 0), nullif(v_add, 0),
            nullif(btrim(coalesce(p_eye, '')), ''),
            v_qty, coalesce(p_alert, 0))
    on conflict on constraint stock_bins_key_uq do update
      set qty_on_hand   = stock_bins.qty_on_hand + v_qty,
          reorder_level = coalesce(p_alert, stock_bins.reorder_level),
          updated_at    = now()
    returning id into v_bin;

    insert into stock_movements (bin_id, delta, reason, note)
    values (v_bin, v_qty, p_reason, p_note);
  end loop;

  return v_count;
end $function$;

CREATE OR REPLACE FUNCTION retail.receive_range(p_product_id uuid, p_qty integer, p_alert integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  p record;
  s numeric; c numeric; a numeric;
  v_eyes text[];
  e text;
  v_count integer := 0;
  v_bin uuid;
  -- A guard, not a preference: an SPH x CYL x ADD grid multiplies fast, and
  -- silently creating tens of thousands of rows helps nobody.
  v_limit constant integer := 5000;
begin
  if p_qty < 0 then raise exception 'Quantity cannot be negative.'; end if;

  select * into p from products
   where id = p_product_id and tracks_stock and deleted_at is null;

  if not found then
    raise exception
      'Cannot hold stock of that product. It is either archived, or set up as a service.'
      using errcode = 'restrict_violation';
  end if;

  if p.sph_min is null or p.sph_max is null or coalesce(p.sph_step, 0) <= 0 then
    raise exception
      'Set an SPH range and step on the product before filling it.'
      using errcode = 'restrict_violation';
  end if;

  v_eyes := case
              when p.eyes = 'R' then array['R']
              when p.eyes = 'L' then array['L']
              else array[null]::text[]
            end;

  s := p.sph_min;
  while s <= p.sph_max loop
    -- Each dimension collapses to a single NULL pass when it has no range,
    -- so one set of loops covers every shape of product.
    c := case when p.cyl_min is not null and coalesce(p.cyl_step, 0) > 0
              then p.cyl_min else null end;
    loop
      a := case when p.add_min is not null and coalesce(p.add_step, 0) > 0
                then p.add_min else null end;
      loop
        foreach e in array v_eyes loop
          v_count := v_count + 1;
          if v_count > v_limit then
            raise exception
              'That range would create more than % bins. Narrow it, or widen the step.', v_limit
              using errcode = 'restrict_violation';
          end if;

          insert into stock_bins
            (product_id, tracks_power, sph, cyl, add_power, eye,
             qty_on_hand, reorder_level)
          values (p.id, p.tracks_power, s, nullif(c, 0), nullif(a, 0), e,
                  p_qty, coalesce(p_alert, 0))
          on conflict on constraint stock_bins_key_uq do update
            set qty_on_hand   = stock_bins.qty_on_hand + p_qty,
                reorder_level = coalesce(p_alert, stock_bins.reorder_level),
                updated_at    = now()
          returning id into v_bin;

          if p_qty <> 0 then
            insert into stock_movements (bin_id, delta, reason, note)
            values (v_bin, p_qty, 'purchase', 'Range fill');
          end if;
        end loop;

        exit when a is null;
        a := a + p.add_step;
        exit when a > p.add_max;
      end loop;

      exit when c is null;
      c := c + p.cyl_step;
      exit when c > p.cyl_max;
    end loop;

    s := s + p.sph_step;
  end loop;

  return v_count;
end $function$;

CREATE OR REPLACE FUNCTION retail.record_purchase(p_supplier_id uuid, p_invoice_no text, p_invoice_date date, p_lines jsonb, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  v_no    text := btrim(coalesce(p_invoice_no, ''));
  v_inv   uuid;
  l       jsonb;
  p       record;
  v_sph   numeric;
  v_cyl   numeric;
  v_add   numeric;
  v_eye   text;
  v_qty   integer;
  v_cost  numeric;
  v_bin   uuid;
  v_count integer := 0;
  v_limit constant integer := 5000;
begin
  if v_no = '' then
    raise exception 'Enter the supplier''s invoice number.'
      using errcode = 'restrict_violation';
  end if;

  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Add at least one line to the purchase.'
      using errcode = 'restrict_violation';
  end if;

  if not exists (select 1 from suppliers
                  where id = p_supplier_id and deleted_at is null) then
    raise exception 'That supplier was not found.'
      using errcode = 'restrict_violation';
  end if;

  insert into purchase_invoices (supplier_id, invoice_no, invoice_date, notes)
  values (p_supplier_id, v_no,
          coalesce(p_invoice_date, (now() at time zone 'Asia/Karachi')::date),
          nullif(btrim(coalesce(p_notes, '')), ''))
  on conflict (supplier_id, lower(btrim(invoice_no))) do nothing
  returning id into v_inv;

  -- Already on file: this is the next product off the same paper invoice.
  if v_inv is null then
    select id into v_inv from purchase_invoices
     where supplier_id = p_supplier_id
       and lower(btrim(invoice_no)) = lower(v_no);
  end if;

  for l in select * from jsonb_array_elements(p_lines)
  loop
    v_qty := coalesce(nullif(l->>'qty', '')::integer, 0);
    continue when v_qty = 0;

    if v_qty < 0 then
      raise exception 'Purchase quantities cannot be negative.'
        using errcode = 'restrict_violation';
    end if;

    v_count := v_count + 1;
    if v_count > v_limit then
      raise exception 'That is more than % lines in one go.', v_limit
        using errcode = 'restrict_violation';
    end if;

    select * into p from products
     where id = (l->>'productId')::uuid and deleted_at is null;
    if not found then
      raise exception 'A product on this purchase was not found, or has been archived.'
        using errcode = 'restrict_violation';
    end if;

    -- Powers only mean something on a lens; anything else is one bin.
    if p.tracks_power then
      v_sph := nullif(l->>'sph', '')::numeric;
      v_cyl := nullif(nullif(l->>'cyl', '')::numeric, 0);
      v_add := nullif(nullif(l->>'add', '')::numeric, 0);
      v_eye := nullif(btrim(coalesce(l->>'eye', '')), '');
      if v_sph is null then
        raise exception 'Enter the SPH for %.', p.name
          using errcode = 'restrict_violation';
      end if;
    else
      v_sph := null; v_cyl := null; v_add := null; v_eye := null;
    end if;

    v_cost := coalesce(nullif(l->>'unitCost', '')::numeric, p.purchase_price);
    if v_cost < 0 then
      raise exception 'A unit cost cannot be negative.'
        using errcode = 'restrict_violation';
    end if;

    insert into purchase_invoice_lines
      (purchase_invoice_id, product_id, product_name,
       sph, cyl, add_power, eye, quantity, unit_cost)
    values (v_inv, p.id, p.name, v_sph, v_cyl, v_add, v_eye, v_qty, v_cost);

    -- Services (coatings, tints) are billed, never held: no bin to move.
    continue when not p.tracks_stock;

    insert into stock_bins
      (product_id, tracks_power, sph, cyl, add_power, eye, qty_on_hand)
    values (p.id, p.tracks_power, v_sph, v_cyl, v_add, v_eye, v_qty)
    on conflict on constraint stock_bins_key_uq do update
      set qty_on_hand = stock_bins.qty_on_hand + v_qty,
          updated_at  = now()
    returning id into v_bin;

    insert into stock_movements (bin_id, delta, reason, note, purchase_invoice_id)
    values (v_bin, v_qty, 'purchase', 'Purchase ' || v_no, v_inv);
  end loop;

  if v_count = 0 then
    raise exception 'Enter a quantity on at least one line.'
      using errcode = 'restrict_violation';
  end if;

  return v_inv;
end $function$;

CREATE OR REPLACE FUNCTION retail.record_sales_return(p_order_id uuid, p_lines jsonb, p_note text DEFAULT NULL::text)
 RETURNS retail.sales_returns
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  o      retail.orders;
  ret    retail.sales_returns;
  e      jsonb;
  l      record;
  v_qty  integer;
  v_done integer;
  v_amt  numeric(12,2);
  v_bin  uuid;
  v_ent  retail.daily_stock_entries;
  v_day  date := (now() at time zone 'Asia/Karachi')::date;
  v_open integer;
  v_total numeric(12,2) := 0;
  v_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Invoice was not found.'; end if;
  if o.issued_at is null then
    raise exception 'Only an issued invoice can have a return.'
      using errcode = 'restrict_violation';
  end if;
  if o.voided_at is not null then
    raise exception 'Invoice % is void, so nothing on it can be returned.', o.invoice_no
      using errcode = 'restrict_violation';
  end if;
  if jsonb_typeof(p_lines) <> 'array' then
    raise exception 'Pick the items that came back.' using errcode = 'restrict_violation';
  end if;

  insert into sales_returns (order_id, customer_id, amount, note)
  values (o.id, o.bill_to_customer_id, 0, nullif(btrim(coalesce(p_note, '')), ''))
  returning * into ret;

  for e in select * from jsonb_array_elements(p_lines)
  loop
    v_qty := coalesce(nullif(e->>'qty', '')::integer, 0);
    continue when v_qty = 0;
    if v_qty < 0 then
      raise exception 'Return quantities cannot be negative.' using errcode = 'restrict_violation';
    end if;

    select ol.*, p.tracks_stock, p.tracks_power
      into l
      from order_lines ol join products p on p.id = ol.product_id
     where ol.id = (e->>'orderLineId')::uuid and ol.order_id = o.id;
    if not found then
      raise exception 'That item is not on invoice %.', o.invoice_no using errcode = 'restrict_violation';
    end if;

    select coalesce(sum(rl.quantity), 0) into v_done
      from sales_return_lines rl where rl.order_line_id = l.id;
    if v_done + v_qty > l.quantity then
      raise exception '% — only % of % can still be returned (% already returned).',
        l.product_name, l.quantity - v_done, l.quantity, v_done
        using errcode = 'restrict_violation';
    end if;

    -- The line's own value, discount included, for the quantity returned.
    v_amt := round(l.line_total * v_qty / l.quantity, 2);
    v_bin := null;
    v_ent := null;

    if l.rx_status is null and l.tracks_stock and l.stock_source = 'daily' then
      -- Back on today's daily register.
      select * into v_ent from daily_stock_entries
       where product_id = l.product_id and entry_date = v_day for update;
      if not found then
        select closing_qty into v_open from daily_stock_entries
         where product_id = l.product_id and entry_date < v_day
         order by entry_date desc limit 1;
        insert into daily_stock_entries (product_id, product_name, unit, entry_date, opening_qty)
        values (l.product_id, l.product_name, l.unit, v_day, coalesce(v_open, 0))
        returning * into v_ent;
      end if;
      update daily_stock_entries set received_qty = received_qty + v_qty where id = v_ent.id;

    elsif l.rx_status is null and l.tracks_stock then
      -- Back into the bin it was sold from: the exact shelf position, else
      -- the both-eyes bin at that power (as issuing falls back), else a new bin.
      select id into v_bin from stock_bins
       where product_id = l.product_id
         and sph is not distinct from (case when l.tracks_power then l.sph end)
         and cyl is not distinct from nullif(l.cyl, 0)
         and add_power is not distinct from nullif(l.add_power, 0)
         and eye is not distinct from l.eye
       for update;
      if v_bin is null and l.eye is not null then
        select id into v_bin from stock_bins
         where product_id = l.product_id
           and sph is not distinct from (case when l.tracks_power then l.sph end)
           and cyl is not distinct from nullif(l.cyl, 0)
           and add_power is not distinct from nullif(l.add_power, 0)
           and eye is null
         for update;
      end if;
      if v_bin is null then
        insert into stock_bins (product_id, tracks_power, sph, cyl, add_power, eye, qty_on_hand)
        values (l.product_id, l.tracks_power, case when l.tracks_power then l.sph end,
                nullif(l.cyl, 0), nullif(l.add_power, 0), l.eye, 0)
        returning id into v_bin;
      end if;
      update stock_bins set qty_on_hand = qty_on_hand + v_qty, updated_at = now()
       where id = v_bin;
      insert into stock_movements (bin_id, delta, reason, order_id, note, return_id)
      values (v_bin, v_qty, 'return', o.id,
              'Return RET-' || lpad(ret.return_no::text, 4, '0'), ret.id);
    end if;

    insert into sales_return_lines
      (return_id, order_line_id, product_id, product_name, unit, eye, sph, cyl, ax,
       add_power, quantity, unit_price, amount, stock_source, bin_id, daily_entry_id)
    values (ret.id, l.id, l.product_id, l.product_name, l.unit, l.eye, l.sph, l.cyl, l.ax,
            l.add_power, v_qty, l.unit_price, v_amt, l.stock_source, v_bin, v_ent.id);

    v_total := v_total + v_amt;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Enter how many of at least one item came back.'
      using errcode = 'restrict_violation';
  end if;

  update sales_returns set amount = v_total where id = ret.id returning * into ret;

  if v_total > 0 then
    insert into ledger_entries (customer_id, entry_date, entry_type, amount, order_id, memo, return_id)
    values (o.bill_to_customer_id, v_day, 'adjustment', -v_total, o.id,
            'Return RET-' || lpad(ret.return_no::text, 4, '0') || ' · Invoice ' || o.invoice_no,
            ret.id);
  end if;

  return ret;
end $function$;

CREATE OR REPLACE FUNCTION retail.release_daily_on_void()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.voided_at is not null and old.voided_at is null then
    perform retail.reverse_daily_outgoing(new.id);
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION retail.release_rx_orders()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if (new.combines_rx or new.combines_orders)
     and new.voided_at is not null and old.voided_at is null then
    update retail.orders set billed_in = null where billed_in = new.id;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION retail.remove_rx_from_invoice(p_rx_order_id uuid)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  rx retail.orders;
  inv retail.orders;
  v_pattern text;
  v_old_incl numeric(12,2);
  v_removed_lines int;
  v_gross numeric(12,2);
  v_disc numeric(12,2);
  v_net numeric(12,2);
  v_gst numeric(12,2);
  v_add numeric(12,2);
  v_incl numeric(12,2);
  v_order_qty int;
  v_lens_qty int;
  v_list text;
  v_delta numeric(12,2);
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into rx from retail.orders where id = p_rx_order_id for update;
  if not found or not rx.is_rx then
    raise exception 'That is not an RX order.' using errcode = 'restrict_violation';
  end if;
  if rx.billed_in is null then
    raise exception 'RX-% is not on an invoice. Delete it from the RX orders instead.',
      lpad(rx.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;

  select * into inv from retail.orders where id = rx.billed_in for update;
  if inv.voided_at is not null then
    raise exception 'The invoice for RX-% is voided, so it cannot be changed.',
      lpad(rx.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;
  if inv.issued_at is null then
    raise exception 'The invoice for RX-% is not issued, so it cannot be changed.',
      lpad(rx.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;

  -- A combined invoice's lines carry the RX number at the end of order_ref.
  v_pattern := '%RX-' || lpad(rx.rx_no::text, 4, '0');
  v_old_incl := inv.amount_incl_tax;

  select count(*) into v_removed_lines
    from retail.order_lines
   where order_id = inv.id and order_ref like v_pattern;
  if v_removed_lines = 0 then
    raise exception 'RX-% has no lines on this invoice.', lpad(rx.rx_no::text, 4, '0')
      using errcode = 'restrict_violation';
  end if;
  if not exists (
    select 1 from retail.order_lines
     where order_id = inv.id and coalesce(order_ref, '') not like v_pattern
  ) then
    raise exception 'RX-% is the only lens on this invoice. Void the invoice instead.',
      lpad(rx.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;
  if exists (
    select 1
      from retail.sales_return_lines rl
      join retail.order_lines l on l.id = rl.order_line_id
     where l.order_id = inv.id and l.order_ref like v_pattern
  ) then
    raise exception 'RX-% has a sales return on this invoice, so it cannot be removed.',
      lpad(rx.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;

  -- The copies are changed on an issued invoice; the maintenance flag is
  -- transaction-local, the same switch reopen_invoice uses.
  perform set_config('app.invoice_maintenance', 'on', true);

  delete from retail.order_lines where order_id = inv.id and order_ref like v_pattern;

  -- The same figures issue_invoice works out for a combined RX invoice.
  select coalesce(sum(l.line_gross), 0),
         coalesce(sum(l.line_discount), 0),
         greatest(count(distinct l.order_ref), 1),
         coalesce(sum(l.quantity) filter
           (where p.tracks_power or p.is_rx or l.rx_status is not null), 0)
    into v_gross, v_disc, v_order_qty, v_lens_qty
    from retail.order_lines l join retail.products p on p.id = l.product_id
   where l.order_id = inv.id;

  v_net  := v_gross - v_disc + coalesce(inv.freight_charge, 0);
  v_gst  := round(v_net * coalesce(inv.gst_rate, 0) / 100, 2);
  v_add  := round(v_net * coalesce(inv.additional_tax_rate, 0) / 100, 2);
  v_incl := v_net + v_gst + v_add;

  -- Released now, so the list of RX orders on the invoice is the remaining ones.
  update retail.orders set billed_in = null where id = rx.id;

  select string_agg('RX-' || lpad(r.rx_no::text, 4, '0'), ', ' order by r.rx_no)
    into v_list
    from retail.orders r where r.billed_in = inv.id;

  update retail.orders set
     order_qty = v_order_qty, lens_qty = v_lens_qty,
     invoice_amount = v_gross, discount_amount = v_disc,
     net_amount = v_net, gst_amount = v_gst, additional_tax_amount = v_add,
     amount_incl_tax = v_incl,
     closing_balance = coalesce(previous_balance, 0) + v_incl,
     notes = 'RX orders: ' || coalesce(v_list, '')
   where id = inv.id
   returning * into inv;

  -- The invoice's own ledger posting follows the new total; nothing else is posted.
  if v_incl = 0 then
    delete from retail.ledger_entries where order_id = inv.id and entry_type = 'invoice';
  else
    update retail.ledger_entries set amount = v_incl
     where order_id = inv.id and entry_type = 'invoice';
  end if;

  -- Invoices issued after this one already carry balances that include the
  -- amount taken off; move them by the same figure.
  v_delta := v_old_incl - v_incl;
  if v_delta <> 0 then
    update retail.orders set
       previous_balance = previous_balance - v_delta,
       closing_balance  = closing_balance - v_delta
     where bill_to_customer_id = inv.bill_to_customer_id
       and issued_at > inv.issued_at
       and previous_balance is not null;
  end if;

  return inv;
end $function$;

CREATE OR REPLACE FUNCTION retail.reopen_invoice(p_order_id uuid)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare o retail.orders;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into o from retail.orders where id = p_order_id for update;
  if not found then raise exception 'Invoice was not found.'; end if;
  if o.issued_at is null then
    raise exception 'That record is not an issued invoice.'
      using errcode = 'restrict_violation';
  end if;
  if o.voided_at is not null then
    raise exception 'A voided invoice cannot be edited, but it can be deleted.'
      using errcode = 'restrict_violation';
  end if;

  perform retail.reverse_invoice_posting(p_order_id);
  perform set_config('app.invoice_maintenance', 'on', true);

  update retail.orders set
     status = 'created',
     dispatched_at = null, delivered_at = null,
     delivered_by = null, delivery_note = null,
     -- Keep the number and date for when it is issued again.
     reserved_invoice_no = coalesce(o.reserved_invoice_no, o.invoice_no),
     reserved_issued_at  = coalesce(o.reserved_issued_at, o.issued_at),
     issued_at = null, invoice_no = null,
     order_qty = null, lens_qty = null,
     invoice_amount = null, discount_amount = null,
     net_amount = null,
     gst_amount = null,
     additional_tax_amount = null,
     amount_incl_tax = null,
     previous_balance = null, closing_balance = null,
     voided_at = null, void_reason = null,
     bill_to_name = null, bill_to_shop = null,
     bill_to_address = null, bill_to_phone = null,
     bill_to_ntn = null, bill_to_strn = null
   where id = p_order_id
   returning * into o;

  return o;
end $function$;

CREATE OR REPLACE FUNCTION retail.restore_trash(p_trash_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  t retail.trash;
  r record;
  v_order uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into t from trash where id = p_trash_id for update;
  if not found then raise exception 'That item is no longer in Recently deleted.'; end if;
  if t.deleted_at < now() - interval '7 days' then
    raise exception 'This was deleted more than 7 days ago and can no longer be restored.'
      using errcode = 'restrict_violation';
  end if;

  perform set_config('app.invoice_maintenance', 'on', true);

  if t.kind = 'order' then
    v_order := (t.payload->'order'->>'id')::uuid;
    if exists (select 1 from orders where id = v_order) then
      raise exception 'This order already exists again.' using errcode = 'restrict_violation';
    end if;

    perform trash_insert_rows('orders', jsonb_build_array(t.payload->'order'));
    perform trash_insert_rows('order_lines', t.payload->'lines');

    -- Its stock movements, applied to the bins again.
    for r in
      select (x->>'bin_id')::uuid as bin_id, sum((x->>'delta')::int)::int as delta
        from jsonb_array_elements(t.payload->'movements') x
       group by 1 order by 1
    loop
      update stock_bins set qty_on_hand = qty_on_hand + r.delta, updated_at = now()
       where id = r.bin_id and qty_on_hand + r.delta >= 0;
      if not found then
        raise exception 'There is not enough stock now to restore this invoice. Receive the stock first, then restore.'
          using errcode = 'restrict_violation';
      end if;
    end loop;
    perform trash_insert_rows('stock_movements', t.payload->'movements');

    perform trash_insert_rows('ledger_entries', t.payload->'ledger');

    -- Its daily-register outgoing, taken again.
    for r in
      select (x->>'entry_id')::uuid as entry_id, sum((x->>'qty')::int)::int as qty
        from jsonb_array_elements(t.payload->'daily') x
       group by 1 order by 1
    loop
      update daily_stock_entries set outgoing_qty = outgoing_qty + r.qty
       where id = r.entry_id
         and opening_qty + received_qty - outgoing_qty - r.qty >= 0;
      if not found then
        raise exception 'The daily register no longer has enough to restore this invoice.'
          using errcode = 'restrict_violation';
      end if;
    end loop;
    perform trash_insert_rows('daily_stock_postings', t.payload->'daily');

    -- The RX orders it billed go back on it, unless billed again since.
    if exists (select 1 from orders
                where id in (select (jsonb_array_elements_text(t.payload->'billed'))::uuid)
                  and billed_in is not null) then
      raise exception 'One of its RX orders is already on another invoice, so this invoice cannot be restored.'
        using errcode = 'restrict_violation';
    end if;
    update orders set billed_in = v_order
     where id in (select (jsonb_array_elements_text(t.payload->'billed'))::uuid);

  elsif t.kind = 'stock_movement' then
    update stock_bins set qty_on_hand = qty_on_hand + (t.payload->>'delta')::int,
                          updated_at = now()
     where id = (t.payload->>'bin_id')::uuid
       and qty_on_hand + (t.payload->>'delta')::int >= 0;
    if not found then
      raise exception 'There is not enough stock now to restore this entry.'
        using errcode = 'restrict_violation';
    end if;
    perform trash_insert_rows('stock_movements', jsonb_build_array(t.payload));

  elsif t.kind = 'ledger_entry' then
    if exists (select 1 from ledger_entries where id = (t.payload->>'id')::uuid) then
      raise exception 'This entry already exists again.' using errcode = 'restrict_violation';
    end if;
    perform trash_insert_rows('ledger_entries', jsonb_build_array(t.payload));

    -- Invoices issued after the entry were stored without it; put it back in.
    update orders set
       previous_balance = previous_balance + (t.payload->>'amount')::numeric,
       closing_balance  = closing_balance  + (t.payload->>'amount')::numeric
     where bill_to_customer_id = (t.payload->>'customer_id')::uuid
       and issued_at > (t.payload->>'created_at')::timestamptz
       and previous_balance is not null;
  end if;

  delete from trash where id = t.id;
  return t.label;
end $function$;

CREATE OR REPLACE FUNCTION retail.reverse_daily_outgoing(p_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare r record;
begin
  for r in
    select entry_id, sum(qty)::int as qty, sum(auto_received)::int as auto_received
      from daily_stock_postings
     where order_id = p_order_id group by entry_id order by entry_id
  loop
    update daily_stock_entries
       set outgoing_qty = greatest(outgoing_qty - r.qty, 0),
           received_qty = greatest(received_qty - r.auto_received, 0)
     where id = r.entry_id;
  end loop;
  delete from daily_stock_postings where order_id = p_order_id;
end $function$;

CREATE OR REPLACE FUNCTION retail.reverse_invoice_posting(p_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare r record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  for r in
    select bin_id, sum(delta)::integer as net_delta
      from retail.stock_movements
     where order_id = p_order_id
     group by bin_id
     order by bin_id
  loop
    if r.net_delta <> 0 then
      update retail.stock_bins
         set qty_on_hand = qty_on_hand - r.net_delta,
             updated_at = now()
       where id = r.bin_id;
    end if;
  end loop;

  delete from retail.stock_movements where order_id = p_order_id;
  delete from retail.ledger_entries where order_id = p_order_id;
  perform retail.reverse_daily_outgoing(p_order_id);
end $function$;

CREATE OR REPLACE FUNCTION retail.set_bin_alert(p_product_id uuid, p_sph numeric, p_cyl numeric, p_add numeric, p_eye text, p_level integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
begin
  if p_level < 0 then raise exception 'An alert quantity cannot be negative.'; end if;

  update stock_bins set reorder_level = p_level, updated_at = now()
   where product_id = p_product_id
     and sph       is not distinct from p_sph
     and cyl       is not distinct from nullif(p_cyl, 0)
     and add_power is not distinct from nullif(p_add, 0)
     and eye       is not distinct from nullif(btrim(coalesce(p_eye, '')), '');
end $function$;

CREATE OR REPLACE FUNCTION retail.set_rx_hold(p_order_id uuid, p_on_hold boolean, p_reason text DEFAULT NULL::text)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare
  o retail.orders;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_entry text;
begin
  if p_on_hold and v_reason is null then
    raise exception 'Enter the reason for the hold.' using errcode = 'restrict_violation';
  end if;
  if v_reason is not null and length(v_reason) > 200 then
    raise exception 'The reason for the hold can be 200 characters at most.'
      using errcode = 'restrict_violation';
  end if;

  select * into o from orders where id = p_order_id for update;
  if not found or not o.is_rx then
    raise exception 'That is not an RX order.' using errcode = 'restrict_violation';
  end if;
  if o.issued_at is not null or o.voided_at is not null or o.billed_in is not null then
    raise exception 'RX-% is already invoiced, so it cannot be put on hold.',
      lpad(o.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;
  if p_on_hold and o.rx_stage = 'back' then
    raise exception 'RX-% is back from the lab, so it cannot be put on hold.',
      lpad(o.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;
  if p_on_hold and o.rx_on_hold then
    raise exception 'RX-% is already on hold.',
      lpad(o.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;
  if not p_on_hold and not o.rx_on_hold then
    raise exception 'RX-% is not on hold.',
      lpad(o.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;

  v_entry := case when p_on_hold
    then 'On hold ' || to_char(now() at time zone 'Asia/Karachi', 'DD Mon YYYY') || ': ' || v_reason
    else 'Hold released ' || to_char(now() at time zone 'Asia/Karachi', 'DD Mon YYYY')
  end;

  update orders set
     rx_on_hold = p_on_hold,
     notes      = concat_ws(E'\n', nullif(btrim(notes), ''), v_entry)
   where id = p_order_id returning * into o;

  return o;
end $function$;

CREATE OR REPLACE FUNCTION retail.set_rx_stage(p_order_id uuid, p_stage text)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare o retail.orders;
begin
  if p_stage not in ('booked', 'sent', 'back') then
    raise exception 'Unknown RX stage %.', p_stage;
  end if;

  select * into o from orders where id = p_order_id for update;
  if not found or not o.is_rx then
    raise exception 'That is not an RX order.' using errcode = 'restrict_violation';
  end if;
  if o.issued_at is not null or o.voided_at is not null or o.billed_in is not null then
    raise exception 'RX-% is already invoiced, so its lab stage is final.',
      lpad(o.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;
  if p_stage = 'back' and o.rx_on_hold then
    raise exception 'RX-% is on hold. Release the hold before it comes back from the lab.',
      lpad(o.rx_no::text, 4, '0') using errcode = 'restrict_violation';
  end if;

  update orders set
     rx_stage   = p_stage,
     rx_sent_at = case when p_stage = 'booked' then null
                       else coalesce(rx_sent_at, now()) end,
     rx_back_at = case when p_stage = 'back' then coalesce(rx_back_at, now()) end
   where id = p_order_id returning * into o;

  update order_lines set
     rx_status   = case when p_stage = 'back' then 'received' else 'ordered' end,
     received_at = case when p_stage = 'back' then o.rx_back_at end
   where order_id = p_order_id and rx_status is not null;

  return o;
end $function$;

CREATE OR REPLACE FUNCTION retail.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin new.updated_at := now(); return new; end $function$;

CREATE OR REPLACE FUNCTION retail.trash_insert_rows(p_table text, p_rows jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare v_cols text;
begin
  if p_rows is null or jsonb_array_length(p_rows) = 0 then return; end if;
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into v_cols
    from information_schema.columns
   where table_schema = 'retail' and table_name = p_table
     and is_generated = 'NEVER';
  execute format(
    'insert into retail.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::retail.%1$I, $1)',
    p_table, v_cols) using p_rows;
end $function$;

CREATE OR REPLACE FUNCTION retail.trash_ledger_entry(p_entry_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  e retail.ledger_entries;
  v_label text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into e from ledger_entries where id = p_entry_id for update;
  if not found then
    raise exception 'That entry was not found.' using errcode = 'restrict_violation';
  end if;
  if e.entry_type::text not in ('payment', 'adjustment')
     or e.order_id is not null or e.return_id is not null then
    raise exception 'Only a payment or an adjustment entered by hand can be removed here. Invoices, voids and returns are removed through their own documents.'
      using errcode = 'restrict_violation';
  end if;

  v_label := coalesce(e.memo, initcap(e.entry_type::text))
          || ' · Rs ' || trim(to_char(abs(e.amount), 'FM999999990.00'))
          || ' · ' || to_char(e.entry_date, 'DD Mon YYYY');

  perform set_config('app.invoice_maintenance', 'on', true);

  -- Invoices issued after the entry carry balances that include it; take it out.
  update orders set
     previous_balance = previous_balance - e.amount,
     closing_balance  = closing_balance  - e.amount
   where bill_to_customer_id = e.customer_id
     and issued_at > e.created_at
     and previous_balance is not null;

  delete from ledger_entries where id = e.id;

  insert into trash (kind, label, payload)
  values ('ledger_entry', v_label, to_jsonb(e))
  returning id into v_id;

  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION retail.trash_order(p_order_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  o retail.orders;
  v_payload jsonb;
  v_label text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'That order was not found.'; end if;
  if o.billed_in is not null then
    raise exception 'This RX order is on a combined invoice. Delete that invoice instead; this order comes back as ready to invoice.'
      using errcode = 'restrict_violation';
  end if;

  v_payload := jsonb_build_object(
    'order', to_jsonb(o),
    'lines', coalesce((select jsonb_agg(to_jsonb(l) order by l.line_no)
                         from order_lines l where l.order_id = o.id), '[]'),
    'movements', coalesce((select jsonb_agg(to_jsonb(m))
                             from stock_movements m where m.order_id = o.id), '[]'),
    'ledger', coalesce((select jsonb_agg(to_jsonb(e))
                          from ledger_entries e where e.order_id = o.id), '[]'),
    'daily', coalesce((select jsonb_agg(to_jsonb(d))
                         from daily_stock_postings d where d.order_id = o.id), '[]'),
    'billed', coalesce((select jsonb_agg(b.id)
                          from orders b where b.billed_in = o.id), '[]'));

  v_label := case
    when o.issued_at is not null then 'Invoice ' || o.invoice_no
    when o.is_rx then 'RX-' || lpad(o.rx_no::text, 4, '0')
    else 'Order ' || o.order_no end
    || ' — ' || coalesce(o.bill_to_shop,
                         (select shop_name from customers where id = o.bill_to_customer_id), '');

  if o.issued_at is not null then
    perform retail.reverse_invoice_posting(o.id);
  end if;
  perform set_config('app.invoice_maintenance', 'on', true);
  update orders set billed_in = null where billed_in = o.id;
  delete from orders where id = o.id;

  insert into trash (kind, label, payload) values ('order', v_label, v_payload)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION retail.trash_stock_movement(p_movement_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  m retail.stock_movements;
  v_label text;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into m from stock_movements where id = p_movement_id for update;
  if not found then raise exception 'That stock entry was not found.'; end if;
  if m.order_id is not null or m.purchase_invoice_id is not null
     or m.reason in ('sale', 'void') then
    raise exception 'This stock entry belongs to an invoice or a purchase. Delete or edit that document instead.'
      using errcode = 'restrict_violation';
  end if;

  update stock_bins set qty_on_hand = qty_on_hand - m.delta, updated_at = now()
   where id = m.bin_id
     and qty_on_hand - m.delta >= 0;
  if not found then
    raise exception 'Some of this stock has already been sold or removed, so this entry cannot be deleted now.'
      using errcode = 'restrict_violation';
  end if;

  select p.name || ' ' || case when m.delta > 0 then '+' else '' end || m.delta
         || ' (' || m.reason::text || ')'
    into v_label
    from stock_bins b join products p on p.id = b.product_id
   where b.id = m.bin_id;

  delete from stock_movements where id = m.id;
  insert into trash (kind, label, payload)
  values ('stock_movement', coalesce(v_label, 'Stock entry'), to_jsonb(m))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION retail.update_ledger_entry(p_entry_id uuid, p_amount numeric, p_method text DEFAULT NULL::text, p_reference text DEFAULT NULL::text, p_memo text DEFAULT NULL::text)
 RETURNS retail.ledger_entries
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  e retail.ledger_entries;
  v_new numeric(12,2);
  v_delta numeric(12,2);
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into e from ledger_entries where id = p_entry_id for update;
  if not found then
    raise exception 'That entry was not found.' using errcode = 'restrict_violation';
  end if;
  if e.entry_type::text not in ('payment', 'adjustment')
     or e.order_id is not null or e.return_id is not null then
    raise exception 'Only a payment or an adjustment entered by hand can be edited here. Invoices, voids and returns are changed through their own documents.'
      using errcode = 'restrict_violation';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter the amount, more than zero.' using errcode = 'restrict_violation';
  end if;
  if e.entry_type = 'payment' and nullif(btrim(coalesce(p_method, '')), '') is null then
    raise exception 'Pick how it was paid.' using errcode = 'restrict_violation';
  end if;

  -- Same direction as before: a payment or a discount is negative.
  v_new := case when e.amount < 0 then -p_amount else p_amount end;
  v_delta := v_new - e.amount;

  perform set_config('app.invoice_maintenance', 'on', true);

  if v_delta <> 0 then
    update orders set
       previous_balance = previous_balance + v_delta,
       closing_balance  = closing_balance  + v_delta
     where bill_to_customer_id = e.customer_id
       and issued_at > e.created_at
       and previous_balance is not null;
  end if;

  update ledger_entries set
     amount         = v_new,
     payment_method = case when e.entry_type = 'payment'
                           then nullif(btrim(p_method), '')::payment_method end,
     reference      = nullif(btrim(coalesce(p_reference, '')), ''),
     memo           = nullif(btrim(coalesce(p_memo, '')), '')
   where id = e.id
   returning * into e;

  return e;
end $function$;

CREATE OR REPLACE FUNCTION retail.update_purchase(p_purchase_id uuid, p_supplier_id uuid, p_invoice_no text, p_invoice_date date, p_lines jsonb, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  v_no text := btrim(coalesce(p_invoice_no, ''));
  v_inv uuid;
  v_old_movements uuid[];
  v_old_lines uuid[];
  m record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  perform 1 from purchase_invoices where id = p_purchase_id for update;
  if not found then
    raise exception 'That purchase was not found.' using errcode = 'restrict_violation';
  end if;

  if exists (select 1 from purchase_invoices
              where supplier_id = p_supplier_id
                and lower(btrim(invoice_no)) = lower(v_no)
                and id <> p_purchase_id) then
    raise exception 'That supplier already has a purchase with invoice number %.', v_no
      using errcode = 'restrict_violation';
  end if;

  -- What the purchase has on file now, before anything changes.
  select coalesce(array_agg(id), '{}') into v_old_movements
    from stock_movements where purchase_invoice_id = p_purchase_id;
  select coalesce(array_agg(id), '{}') into v_old_lines
    from purchase_invoice_lines where purchase_invoice_id = p_purchase_id;

  update purchase_invoices set
     supplier_id  = p_supplier_id,
     invoice_no   = v_no,
     invoice_date = coalesce(p_invoice_date, invoice_date),
     notes        = nullif(btrim(coalesce(p_notes, '')), '')
   where id = p_purchase_id;

  -- The new lines, through the same path a new purchase takes. The header
  -- matches the one just saved, so they are added to this purchase.
  v_inv := retail.record_purchase(p_supplier_id, v_no, p_invoice_date, p_lines, p_notes);
  if v_inv is distinct from p_purchase_id then
    raise exception 'The purchase could not be updated.' using errcode = 'restrict_violation';
  end if;

  -- Take out what was there before, reversing its stock.
  begin
    for m in select bin_id, delta from stock_movements where id = any(v_old_movements) loop
      update stock_bins set qty_on_hand = qty_on_hand - m.delta, updated_at = now()
       where id = m.bin_id;
    end loop;
  exception when check_violation then
    raise exception 'Some of this purchase has already been sold, so it cannot be changed that far. Only what is still on the shelf can be taken back.'
      using errcode = 'restrict_violation';
  end;

  delete from stock_movements where id = any(v_old_movements);
  delete from purchase_invoice_lines where id = any(v_old_lines);

  return v_inv;
end $function$;

CREATE OR REPLACE FUNCTION retail.update_rx_invoice_lenses(p_invoice_id uuid, p_patients jsonb, p_lines jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'retail', 'pg_temp'
AS $function$
declare
  inv retail.orders;
  rx retail.orders;
  r record;
  v_lines jsonb := coalesce(p_lines, '[]'::jsonb);
  v_count int := jsonb_array_length(coalesce(p_lines, '[]'::jsonb));
  v_found int;
  v_mirrored int;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = 'insufficient_privilege';
  end if;

  select * into inv from retail.orders where id = p_invoice_id for update;
  if not found or not inv.combines_rx
     or inv.issued_at is not null or inv.voided_at is not null then
    raise exception 'Only a reopened, combined RX invoice can have its lenses changed.'
      using errcode = 'restrict_violation';
  end if;

  select count(distinct l.id) into v_found
    from retail.order_lines l
    join jsonb_to_recordset(v_lines) as x(id uuid) on x.id = l.id
   where l.order_id = p_invoice_id and l.rx_status is not null;
  if v_found <> v_count then
    raise exception 'A lens in this change is no longer on the invoice. Refresh the page and try again.'
      using errcode = 'restrict_violation';
  end if;

  -- The invoice is a draft while reopened, so its own lines change freely.
  update retail.order_lines l set
         sph = x.sph, cyl = x.cyl, ax = x.ax, add_power = x.add_power,
         unit_price = x.unit_price, discount_pct = x.discount_pct,
         quantity = x.quantity
    from jsonb_to_recordset(v_lines) as x(
           id uuid, sph numeric, cyl numeric, ax integer, add_power numeric,
           unit_price numeric, discount_pct numeric, quantity integer)
   where l.id = x.id and l.order_id = p_invoice_id;

  -- From here the billed RX orders are written, which the freeze triggers refuse
  -- unless this transaction-local switch is on.
  perform set_config('app.invoice_maintenance', 'on', true);

  for r in
    select * from jsonb_to_recordset(coalesce(p_patients, '[]'::jsonb))
             as x(rx_no integer, patient_name text)
  loop
    select * into rx from retail.orders
     where is_rx and billed_in = p_invoice_id and rx_no = r.rx_no
       for update;
    if not found then
      raise exception 'RX-% is not billed on this invoice.', lpad(r.rx_no::text, 4, '0')
        using errcode = 'restrict_violation';
    end if;

    update retail.order_lines set patient_name = r.patient_name
     where order_id = p_invoice_id
       and order_ref like ('%RX-' || lpad(r.rx_no::text, 4, '0'));

    -- On an RX order the patient is the line reference, unless an order number
    -- was given. Only a reference that was the old name follows the new one.
    update retail.order_lines set order_ref = r.patient_name
     where order_id = rx.id and order_ref is not distinct from rx.patient_name;

    update retail.orders set patient_name = r.patient_name where id = rx.id;
  end loop;

  update retail.order_lines s set
         sph = x.sph, cyl = x.cyl, ax = x.ax, add_power = x.add_power,
         unit_price = x.unit_price, discount_pct = x.discount_pct,
         quantity = x.quantity
    from (select l.id,
                 substring(l.order_ref from 'RX-(\d+)$')::integer as rx_no,
                 row_number() over (
                   partition by substring(l.order_ref from 'RX-(\d+)$')
                   order by l.line_no) as n
            from retail.order_lines l
           where l.order_id = p_invoice_id and l.rx_status is not null) il
    join jsonb_to_recordset(v_lines) as x(
           id uuid, sph numeric, cyl numeric, ax integer, add_power numeric,
           unit_price numeric, discount_pct numeric, quantity integer)
      on x.id = il.id
    join (select sl.id, o.rx_no,
                 row_number() over (partition by o.id order by sl.line_no) as n
            from retail.order_lines sl
            join retail.orders o on o.id = sl.order_id
           where o.is_rx and o.billed_in = p_invoice_id
             and sl.rx_status is not null) src
      on src.rx_no = il.rx_no and src.n = il.n
   where s.id = src.id;
  get diagnostics v_mirrored = row_count;

  if v_mirrored <> v_count then
    raise exception 'These lenses no longer match their RX orders, so they cannot be changed here.'
      using errcode = 'restrict_violation';
  end if;

  perform set_config('app.invoice_maintenance', 'off', true);
end $function$;

CREATE OR REPLACE FUNCTION retail.void_invoice(p_order_id uuid, p_reason text)
 RETURNS retail.orders
 LANGUAGE plpgsql
 SET search_path TO 'retail'
AS $function$
declare o retail.orders; r record;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'Order % was not found.', p_order_id; end if;
  if o.issued_at is null then
    raise exception 'Order % was never invoiced.', o.order_no; end if;
  if o.voided_at is not null then
    raise exception 'Invoice % is already void.', o.invoice_no; end if;

  for r in select m.bin_id, -sum(m.delta)::int as qty
             from stock_movements m
            where m.order_id = p_order_id and m.reason = 'sale'
            group by m.bin_id order by m.bin_id
  loop
    update stock_bins set qty_on_hand = qty_on_hand + r.qty, updated_at = now()
     where id = r.bin_id;
    insert into stock_movements (bin_id, delta, reason, order_id, note)
    values (r.bin_id, r.qty, 'void', p_order_id, p_reason);
  end loop;

  -- An 'adjustment', so the partial unique index on invoice entries allows it
  -- to carry the same order_id and stay joinable. Skipped for a zero-value
  -- invoice, which never posted an entry to reverse.
  if o.amount_incl_tax <> 0 then
    insert into ledger_entries (customer_id, entry_type, amount, order_id, memo)
    values (o.bill_to_customer_id, 'adjustment', -o.amount_incl_tax, o.id,
            'Void of invoice ' || o.invoice_no || ' — ' || p_reason);
  end if;

  update orders set voided_at = now(), void_reason = p_reason, status = 'cancelled'
   where id = p_order_id returning * into o;
  return o;
end $function$;

create or replace view retail.business_totals with (security_invoker = true) as
WITH non_rx_invoices AS (
         SELECT o.id,
            o.amount_incl_tax,
            COALESCE(sum(l.line_total) FILTER (WHERE l.stock_source = 'normal'::text), 0::numeric) AS normal_lines,
            COALESCE(sum(l.line_total) FILTER (WHERE l.stock_source = 'daily'::text), 0::numeric) AS daily_lines,
            COALESCE(sum(l.line_total), 0::numeric) AS all_lines
           FROM retail.orders o
             JOIN retail.order_lines l ON l.order_id = o.id
          WHERE o.issued_at IS NOT NULL AND o.voided_at IS NULL AND NOT (o.combines_rx OR o.is_rx)
          GROUP BY o.id, o.amount_incl_tax
        )
 SELECT ( SELECT COALESCE(sum(
                CASE
                    WHEN non_rx_invoices.all_lines = 0::numeric THEN
                    CASE
                        WHEN non_rx_invoices.normal_lines > 0::numeric OR non_rx_invoices.daily_lines = 0::numeric THEN non_rx_invoices.amount_incl_tax
                        ELSE 0::numeric
                    END
                    ELSE non_rx_invoices.amount_incl_tax * non_rx_invoices.normal_lines / non_rx_invoices.all_lines
                END), 0::numeric)::numeric(14,2) AS "coalesce"
           FROM non_rx_invoices) AS stock_sales,
    ( SELECT COALESCE(sum(o.amount_incl_tax), 0::numeric)::numeric(14,2) AS "coalesce"
           FROM retail.orders o
          WHERE o.issued_at IS NOT NULL AND o.voided_at IS NULL AND (o.combines_rx OR o.is_rx)) AS rx_sales,
    ( SELECT COALESCE(sum(l.line_total), 0::numeric)::numeric(14,2) AS "coalesce"
           FROM retail.purchase_invoice_lines l) AS stock_purchases,
    ( SELECT COALESCE(sum(COALESCE(l.unit_cost, 0::numeric) * l.quantity::numeric), 0::numeric)::numeric(14,2) AS "coalesce"
           FROM retail.order_lines l
             JOIN retail.orders o ON o.id = l.order_id
          WHERE o.issued_at IS NOT NULL AND o.voided_at IS NULL AND (o.combines_rx OR o.is_rx) AND l.rx_status IS NOT NULL) AS rx_purchases,
    ( SELECT COALESCE(sum(
                CASE
                    WHEN non_rx_invoices.all_lines = 0::numeric THEN
                    CASE
                        WHEN non_rx_invoices.daily_lines > 0::numeric THEN non_rx_invoices.amount_incl_tax
                        ELSE 0::numeric
                    END
                    ELSE non_rx_invoices.amount_incl_tax * non_rx_invoices.daily_lines / non_rx_invoices.all_lines
                END), 0::numeric)::numeric(14,2) AS "coalesce"
           FROM non_rx_invoices) AS daily_sales,
    ( SELECT COALESCE(sum(COALESCE(l.unit_cost, 0::numeric) * l.quantity::numeric), 0::numeric)::numeric(14,2) AS "coalesce"
           FROM retail.order_lines l
             JOIN retail.orders o ON o.id = l.order_id
          WHERE o.issued_at IS NOT NULL AND o.voided_at IS NULL AND NOT (o.combines_rx OR o.is_rx) AND l.stock_source = 'daily'::text) AS daily_purchases;;

create or replace view retail.customer_balances with (security_invoker = true) as
SELECT c.id AS customer_id,
    c.customer_name,
    c.shop_name,
    c.area,
    c.phone,
    c.opening_balance,
    COALESCE(sum(l.amount) FILTER (WHERE l.entry_type = 'invoice'::retail.ledger_entry_type), 0::numeric) AS invoiced,
    COALESCE(- sum(l.amount) FILTER (WHERE l.entry_type = 'payment'::retail.ledger_entry_type), 0::numeric) AS paid,
    COALESCE(sum(l.amount) FILTER (WHERE l.entry_type = 'adjustment'::retail.ledger_entry_type), 0::numeric) AS adjustments,
    c.opening_balance + COALESCE(sum(l.amount), 0::numeric) AS balance
   FROM retail.customers c
     LEFT JOIN retail.ledger_entries l ON l.customer_id = c.id
  WHERE c.deleted_at IS NULL
  GROUP BY c.id;;

create or replace view retail.customer_statement with (security_invoker = true) as
WITH statement_rows AS (
         SELECT c.id AS customer_id,
            0 AS ord,
            c.opening_balance_date AS entry_date,
            'opening'::text AS kind,
            NULL::uuid AS entry_id,
            NULL::bigint AS invoice_no,
            'Opening balance'::text AS description,
            c.opening_balance AS amount,
            c.created_at AS seq_at,
            '00000000-0000-0000-0000-000000000000'::uuid AS seq_id,
            NULL::text AS sale_type,
            false AS removable
           FROM retail.customers c
          WHERE c.deleted_at IS NULL
        UNION ALL
         SELECT l.customer_id,
            1,
            l.entry_date,
            l.entry_type::text AS entry_type,
            l.id,
            o.invoice_no,
                CASE
                    WHEN l.entry_type = 'invoice'::retail.ledger_entry_type AND o.combines_rx THEN 'RX: '::text || COALESCE(( SELECT string_agg(('RX-'::text || lpad(r.rx_no::text, 4, '0'::text)) ||
                            CASE
                                WHEN NULLIF(btrim(r.lab_order_no), ''::text) IS NULL THEN ''::text
                                ELSE ' / Lab '::text || btrim(r.lab_order_no)
                            END, ', '::text ORDER BY r.rx_no) AS string_agg
                       FROM retail.orders r
                      WHERE r.billed_in = o.id), 'combined RX invoice'::text)
                    WHEN l.entry_type = 'invoice'::retail.ledger_entry_type AND o.is_rx THEN ('RX-'::text || lpad(o.rx_no::text, 4, '0'::text)) ||
                    CASE
                        WHEN NULLIF(btrim(o.lab_order_no), ''::text) IS NULL THEN ''::text
                        ELSE ' / Lab '::text || btrim(o.lab_order_no)
                    END
                    ELSE COALESCE(l.memo, initcap(l.entry_type::text))
                END AS description,
            l.amount,
            l.created_at,
            l.id,
                CASE
                    WHEN l.entry_type = 'invoice'::retail.ledger_entry_type AND (o.combines_rx OR o.is_rx) THEN 'rx'::text
                    WHEN l.entry_type = 'invoice'::retail.ledger_entry_type THEN 'stock'::text
                    WHEN l.entry_type = 'adjustment'::retail.ledger_entry_type THEN 'adjustment'::text
                    ELSE NULL::text
                END AS sale_type,
            (l.entry_type = ANY (ARRAY['payment'::retail.ledger_entry_type, 'adjustment'::retail.ledger_entry_type])) AND l.order_id IS NULL AND l.return_id IS NULL AS removable
           FROM retail.ledger_entries l
             LEFT JOIN retail.orders o ON o.id = l.order_id
        )
 SELECT customer_id,
    entry_date,
    kind,
    entry_id,
    invoice_no,
    description,
        CASE
            WHEN amount > 0::numeric THEN amount
            ELSE NULL::numeric
        END AS debit,
        CASE
            WHEN amount < 0::numeric THEN - amount
            ELSE NULL::numeric
        END AS credit,
    amount,
    sum(amount) OVER (PARTITION BY customer_id ORDER BY ord, entry_date, seq_at, seq_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_balance,
    sale_type,
    row_number() OVER (PARTITION BY customer_id ORDER BY ord, entry_date, seq_at, seq_id) AS statement_seq,
    removable
   FROM statement_rows;;

create or replace view retail.low_stock with (security_invoker = true) as
WITH held AS (
         SELECT b.id AS bin_id,
            p.id AS product_id,
            p.name,
            p.category,
            b.sph,
            b.cyl,
            b.add_power,
            b.eye,
            b.qty_on_hand,
            GREATEST(b.reorder_level, COALESCE(p.alert_qty, 0)) AS reorder_level
           FROM retail.stock_bins b
             JOIN retail.products p ON p.id = b.product_id
          WHERE p.deleted_at IS NULL
        ), ranged AS (
         SELECT p.id,
            p.sku,
            p.name,
            p.category,
            p.unit,
            p.list_price,
            p.tracks_power,
            p.tracks_stock,
            p.created_at,
            p.updated_at,
            p.deleted_at,
            p.purchase_price,
            p.tracks_cyl,
            p.tracks_add,
            p.tracks_eye,
            p.sph_min,
            p.sph_max,
            p.sph_step,
            p.cyl_min,
            p.cyl_max,
            p.cyl_step,
            p.add_min,
            p.add_max,
            p.add_step,
            p.axis_min,
            p.axis_max,
            p.axis_step,
            p.eyes,
            p.alert_qty,
            p.lens_sign,
            p.cyl_min IS NOT NULL AND p.cyl_max IS NOT NULL AND COALESCE(p.cyl_step, 0::numeric) > 0::numeric AND p.cyl_max >= p.cyl_min AND (p.cyl_min <> 0::numeric OR p.cyl_max <> 0::numeric) AS has_cyl,
            p.add_min IS NOT NULL AND p.add_max IS NOT NULL AND COALESCE(p.add_step, 0::numeric) > 0::numeric AND p.add_max >= p.add_min AND (p.add_min <> 0::numeric OR p.add_max <> 0::numeric) AS has_add
           FROM retail.products p
          WHERE p.deleted_at IS NULL AND p.tracks_stock AND p.tracks_power AND p.alert_qty IS NOT NULL AND p.sph_min IS NOT NULL AND p.sph_max IS NOT NULL AND COALESCE(p.sph_step, 0::numeric) > 0::numeric AND p.sph_max >= p.sph_min
        ), positions AS (
         SELECT r.id AS product_id,
            r.name,
            r.category,
            r.alert_qty,
            r.sph_min + s.i::numeric * r.sph_step AS sph,
            c.cyl,
            a.add_power
           FROM ranged r
             CROSS JOIN LATERAL generate_series(0, floor((r.sph_max - r.sph_min) / r.sph_step)::integer) s(i)
             CROSS JOIN LATERAL ( SELECT NULLIF(r.cyl_min + g.j::numeric * r.cyl_step, 0::numeric) AS cyl
                   FROM generate_series(0, floor((r.cyl_max - r.cyl_min) / r.cyl_step)::integer) g(j)
                  WHERE r.has_cyl
                UNION ALL
                 SELECT NULL::numeric AS "numeric"
                  WHERE NOT r.has_cyl) c
             CROSS JOIN LATERAL ( SELECT NULLIF(r.add_min + g.j::numeric * r.add_step, 0::numeric) AS add_power
                   FROM generate_series(0, floor((r.add_max - r.add_min) / r.add_step)::integer) g(j)
                  WHERE r.has_add
                UNION ALL
                 SELECT NULL::numeric AS "numeric"
                  WHERE NOT r.has_add) a
        )
 SELECT h.bin_id,
    h.product_id,
    h.name,
    h.category,
    h.sph,
    h.cyl,
    h.add_power,
    h.eye,
    h.qty_on_hand,
    h.reorder_level,
    h.reorder_level - h.qty_on_hand AS shortfall
   FROM held h
  WHERE h.qty_on_hand <= h.reorder_level
UNION ALL
 SELECT NULL::uuid AS bin_id,
    pos.product_id,
    pos.name,
    pos.category,
    pos.sph,
    pos.cyl,
    pos.add_power,
    NULL::text AS eye,
    0 AS qty_on_hand,
    pos.alert_qty AS reorder_level,
    pos.alert_qty AS shortfall
   FROM positions pos
  WHERE NOT (EXISTS ( SELECT 1
           FROM retail.stock_bins b
          WHERE b.product_id = pos.product_id AND b.sph = pos.sph AND NOT b.cyl IS DISTINCT FROM pos.cyl AND NOT b.add_power IS DISTINCT FROM pos.add_power));;

create or replace view retail.purchase_invoice_totals with (security_invoker = true) as
SELECT i.id,
    i.supplier_id,
    s.name AS supplier_name,
    i.invoice_no,
    i.invoice_date,
    i.notes,
    i.created_at,
    count(l.id)::integer AS line_count,
    COALESCE(sum(l.quantity), 0::bigint)::integer AS total_qty,
    COALESCE(sum(l.line_total), 0::numeric) AS total_amount
   FROM retail.purchase_invoices i
     JOIN retail.suppliers s ON s.id = i.supplier_id
     LEFT JOIN retail.purchase_invoice_lines l ON l.purchase_invoice_id = i.id
  GROUP BY i.id, s.name;;

create or replace view retail.rx_monthly with (security_invoker = true) as
SELECT date_trunc('month'::text, (o.issued_at AT TIME ZONE 'Asia/Karachi'::text))::date AS month,
    count(*)::integer AS lines,
    COALESCE(sum(l.quantity), 0::bigint)::integer AS lenses,
    COALESCE(sum(l.line_total), 0::numeric)::numeric(12,2) AS sales,
    COALESCE(sum(COALESCE(l.unit_cost, 0::numeric) * l.quantity::numeric), 0::numeric)::numeric(12,2) AS cost,
    COALESCE(sum(l.line_total - COALESCE(l.unit_cost, 0::numeric) * l.quantity::numeric), 0::numeric)::numeric(12,2) AS profit,
    count(*) FILTER (WHERE l.unit_cost IS NULL)::integer AS missing_cost
   FROM retail.order_lines l
     JOIN retail.orders o ON o.id = l.order_id
  WHERE l.rx_status IS NOT NULL AND o.issued_at IS NOT NULL AND o.voided_at IS NULL
  GROUP BY (date_trunc('month'::text, (o.issued_at AT TIME ZONE 'Asia/Karachi'::text))::date);;

create or replace view retail.sales_by_channel_monthly with (security_invoker = true) as
SELECT date_trunc('month'::text, (o.issued_at AT TIME ZONE 'Asia/Karachi'::text))::date AS month,
        CASE
            WHEN l.rx_status IS NOT NULL THEN 'rx'::text
            WHEN l.stock_source = 'daily'::text THEN 'daily'::text
            ELSE 'stock'::text
        END AS channel,
    COALESCE(sum(l.line_total), 0::numeric)::numeric(12,2) AS sales,
    COALESCE(sum(l.unit_cost * l.quantity::numeric) FILTER (WHERE l.unit_cost IS NOT NULL), 0::numeric)::numeric(12,2) AS cost,
    COALESCE(sum(l.line_total) FILTER (WHERE l.unit_cost IS NOT NULL), 0::numeric)::numeric(12,2) AS known_sales,
    count(*) FILTER (WHERE l.unit_cost IS NULL)::integer AS lines_without_cost
   FROM retail.order_lines l
     JOIN retail.orders o ON o.id = l.order_id
  WHERE o.issued_at IS NOT NULL AND o.voided_at IS NULL
  GROUP BY (date_trunc('month'::text, (o.issued_at AT TIME ZONE 'Asia/Karachi'::text))::date), (
        CASE
            WHEN l.rx_status IS NOT NULL THEN 'rx'::text
            WHEN l.stock_source = 'daily'::text THEN 'daily'::text
            ELSE 'stock'::text
        END);;

create or replace view retail.sales_returns_monthly with (security_invoker = true) as
SELECT date_trunc('month'::text, (returned_at AT TIME ZONE 'Asia/Karachi'::text))::date AS month,
    COALESCE(sum(amount), 0::numeric)::numeric(12,2) AS amount
   FROM retail.sales_returns r
  GROUP BY (date_trunc('month'::text, (returned_at AT TIME ZONE 'Asia/Karachi'::text))::date);;

CREATE INDEX customers_active_idx ON retail.customers USING btree (area, shop_name) WHERE (deleted_at IS NULL);
CREATE UNIQUE INDEX customers_shop_area_uq ON retail.customers USING btree (lower(shop_name), lower(area)) WHERE (deleted_at IS NULL);
CREATE INDEX daily_stock_entries_date_idx ON retail.daily_stock_entries USING btree (entry_date DESC, updated_at DESC);
CREATE INDEX daily_stock_postings_order_idx ON retail.daily_stock_postings USING btree (order_id);
CREATE INDEX expenses_date_idx ON retail.expenses USING btree (expense_date DESC) WHERE (deleted_at IS NULL);
CREATE UNIQUE INDEX ledger_one_per_invoice ON retail.ledger_entries USING btree (order_id) WHERE (entry_type = 'invoice'::retail.ledger_entry_type);
CREATE INDEX ledger_statement_idx ON retail.ledger_entries USING btree (customer_id, entry_date, created_at, id);
CREATE INDEX order_lines_order_idx ON retail.order_lines USING btree (order_id, line_no);
CREATE INDEX order_lines_order_source_idx ON retail.order_lines USING btree (order_id, stock_source);
CREATE INDEX order_lines_product_idx ON retail.order_lines USING btree (product_id);
CREATE INDEX order_lines_rx_idx ON retail.order_lines USING btree (rx_status, sph, cyl, add_power) WHERE (rx_status IS NOT NULL);
CREATE INDEX orders_billed_in_idx ON retail.orders USING btree (billed_in) WHERE (billed_in IS NOT NULL);
CREATE INDEX orders_customer_idx ON retail.orders USING btree (bill_to_customer_id, issued_at DESC);
CREATE INDEX orders_issued_idx ON retail.orders USING btree (issued_at DESC) WHERE (issued_at IS NOT NULL);
CREATE INDEX orders_open_idx ON retail.orders USING btree (status, created_at) WHERE (status = ANY (ARRAY['created'::retail.order_status, 'dispatched'::retail.order_status]));
CREATE UNIQUE INDEX orders_reserved_invoice_no_uq ON retail.orders USING btree (reserved_invoice_no) WHERE (reserved_invoice_no IS NOT NULL);
CREATE INDEX orders_rx_idx ON retail.orders USING btree (is_rx, created_at DESC);
CREATE INDEX products_active_idx ON retail.products USING btree (category, name) WHERE (deleted_at IS NULL);
CREATE INDEX purchase_invoice_lines_invoice_idx ON retail.purchase_invoice_lines USING btree (purchase_invoice_id);
CREATE INDEX purchase_invoice_lines_product_idx ON retail.purchase_invoice_lines USING btree (product_id);
CREATE INDEX purchase_invoices_date_idx ON retail.purchase_invoices USING btree (invoice_date DESC, created_at DESC);
CREATE UNIQUE INDEX purchase_invoices_supplier_no_uq ON retail.purchase_invoices USING btree (supplier_id, lower(btrim(invoice_no)));
CREATE INDEX sales_return_lines_line_idx ON retail.sales_return_lines USING btree (order_line_id);
CREATE INDEX sales_return_lines_return_idx ON retail.sales_return_lines USING btree (return_id);
CREATE INDEX sales_returns_order_idx ON retail.sales_returns USING btree (order_id);
CREATE INDEX sales_returns_returned_idx ON retail.sales_returns USING btree (returned_at DESC);
CREATE INDEX stock_bins_low_idx ON retail.stock_bins USING btree (product_id) WHERE (qty_on_hand <= reorder_level);
CREATE INDEX stock_movements_bin_idx ON retail.stock_movements USING btree (bin_id, created_at DESC);
CREATE INDEX stock_movements_order_idx ON retail.stock_movements USING btree (order_id) WHERE (order_id IS NOT NULL);
CREATE INDEX stock_movements_purchase_idx ON retail.stock_movements USING btree (purchase_invoice_id) WHERE (purchase_invoice_id IS NOT NULL);
CREATE UNIQUE INDEX suppliers_name_uq ON retail.suppliers USING btree (lower(btrim(name))) WHERE (deleted_at IS NULL);
CREATE INDEX trash_deleted_at_idx ON retail.trash USING btree (deleted_at DESC);

CREATE TRIGGER customers_touch BEFORE UPDATE ON retail.customers FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER daily_stock_entries_touch BEFORE UPDATE ON retail.daily_stock_entries FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER expenses_touch BEFORE UPDATE ON retail.expenses FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER order_lines_freeze BEFORE INSERT OR DELETE OR UPDATE ON retail.order_lines FOR EACH ROW EXECUTE FUNCTION retail.freeze_issued_lines();
CREATE TRIGGER order_lines_touch BEFORE UPDATE ON retail.order_lines FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER orders_freeze BEFORE UPDATE ON retail.orders FOR EACH ROW EXECUTE FUNCTION retail.freeze_issued_order();
CREATE TRIGGER orders_guard_returns BEFORE DELETE OR UPDATE OF issued_at, voided_at ON retail.orders FOR EACH ROW EXECUTE FUNCTION retail.guard_returned_invoice();
CREATE TRIGGER orders_number_rx BEFORE INSERT OR UPDATE OF is_rx ON retail.orders FOR EACH ROW EXECUTE FUNCTION retail.number_rx_order();
CREATE TRIGGER orders_release_daily AFTER UPDATE OF voided_at ON retail.orders FOR EACH ROW EXECUTE FUNCTION retail.release_daily_on_void();
CREATE TRIGGER orders_release_rx AFTER UPDATE OF voided_at ON retail.orders FOR EACH ROW EXECUTE FUNCTION retail.release_rx_orders();
CREATE TRIGGER orders_touch BEFORE UPDATE ON retail.orders FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER products_touch BEFORE UPDATE ON retail.products FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER purchase_invoices_touch BEFORE UPDATE ON retail.purchase_invoices FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER stock_bins_touch BEFORE UPDATE ON retail.stock_bins FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();
CREATE TRIGGER suppliers_touch BEFORE UPDATE ON retail.suppliers FOR EACH ROW EXECUTE FUNCTION retail.set_updated_at();

alter table retail.counters enable row level security;
alter table retail.customers enable row level security;
alter table retail.daily_stock_entries enable row level security;
alter table retail.daily_stock_postings enable row level security;
alter table retail.expenses enable row level security;
alter table retail.ledger_entries enable row level security;
alter table retail.order_lines enable row level security;
alter table retail.orders enable row level security;
alter table retail.products enable row level security;
alter table retail.purchase_invoice_lines enable row level security;
alter table retail.purchase_invoices enable row level security;
alter table retail.sales_return_lines enable row level security;
alter table retail.sales_returns enable row level security;
alter table retail.stock_bins enable row level security;
alter table retail.stock_movements enable row level security;
alter table retail.suppliers enable row level security;
alter table retail.trash enable row level security;
create policy "bump" on retail.counters as PERMISSIVE for UPDATE to authenticated using (true) with check (true);
create policy "read" on retail.counters as PERMISSIVE for SELECT to authenticated using (true);
create policy "owner_all" on retail.customers as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "daily_stock_add" on retail.daily_stock_entries as PERMISSIVE for INSERT to authenticated with check (true);
create policy "daily_stock_change" on retail.daily_stock_entries as PERMISSIVE for UPDATE to authenticated using (true) with check (true);
create policy "daily_stock_read" on retail.daily_stock_entries as PERMISSIVE for SELECT to authenticated using (true);
create policy "daily_postings_all" on retail.daily_stock_postings as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "owner_all" on retail.expenses as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "append" on retail.ledger_entries as PERMISSIVE for INSERT to authenticated with check (true);
create policy "read" on retail.ledger_entries as PERMISSIVE for SELECT to authenticated using (true);
create policy "owner_all" on retail.order_lines as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "owner_all" on retail.orders as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "owner_all" on retail.products as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "append" on retail.purchase_invoice_lines as PERMISSIVE for INSERT to authenticated with check (true);
create policy "edit_cost" on retail.purchase_invoice_lines as PERMISSIVE for UPDATE to authenticated using (true) with check (true);
create policy "read" on retail.purchase_invoice_lines as PERMISSIVE for SELECT to authenticated using (true);
create policy "append" on retail.purchase_invoices as PERMISSIVE for INSERT to authenticated with check (true);
create policy "read" on retail.purchase_invoices as PERMISSIVE for SELECT to authenticated using (true);
create policy "read" on retail.sales_return_lines as PERMISSIVE for SELECT to authenticated using (true);
create policy "read" on retail.sales_returns as PERMISSIVE for SELECT to authenticated using (true);
create policy "owner_all" on retail.stock_bins as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "append" on retail.stock_movements as PERMISSIVE for INSERT to authenticated with check (true);
create policy "read" on retail.stock_movements as PERMISSIVE for SELECT to authenticated using (true);
create policy "owner_all" on retail.suppliers as PERMISSIVE for ALL to authenticated using (true) with check (true);
create policy "trash_read" on retail.trash as PERMISSIVE for SELECT to authenticated using (true);

revoke all on table retail.daily_stock_postings from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.daily_stock_postings to service_role;
grant INSERT, SELECT, DELETE on table retail.daily_stock_postings to authenticated;
revoke all on sequence retail.return_no_seq from public, anon, authenticated, service_role;
grant SELECT, UPDATE, USAGE on sequence retail.return_no_seq to authenticated;
grant SELECT, UPDATE, USAGE on sequence retail.return_no_seq to service_role;
revoke all on sequence retail.order_no_seq from public, anon, authenticated, service_role;
grant SELECT, UPDATE, USAGE on sequence retail.order_no_seq to authenticated;
grant SELECT, UPDATE, USAGE on sequence retail.order_no_seq to service_role;
revoke all on table retail.customers from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.customers to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.customers to service_role;
revoke all on table retail.stock_movements from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.stock_movements to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.stock_movements to service_role;
revoke all on table retail.order_lines from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.order_lines to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.order_lines to service_role;
revoke all on table retail.ledger_entries from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.ledger_entries to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.ledger_entries to service_role;
revoke all on table retail.counters from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.counters to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.counters to service_role;
revoke all on table retail.customer_statement from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.customer_statement to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.customer_statement to service_role;
revoke all on table retail.customer_balances from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.customer_balances to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.customer_balances to service_role;
revoke all on table retail.stock_bins from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.stock_bins to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.stock_bins to service_role;
revoke all on table retail.products from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.products to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.products to service_role;
revoke all on table retail.orders from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.orders to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.orders to service_role;
revoke all on table retail.suppliers from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.suppliers to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.suppliers to service_role;
revoke all on table retail.purchase_invoices from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.purchase_invoices to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.purchase_invoices to service_role;
revoke all on table retail.purchase_invoice_lines from public, anon, authenticated, service_role;
grant INSERT, SELECT, DELETE on table retail.purchase_invoice_lines to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.purchase_invoice_lines to service_role;
revoke all on table retail.purchase_invoice_totals from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.purchase_invoice_totals to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.purchase_invoice_totals to service_role;
revoke all on table retail.business_totals from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.business_totals to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.business_totals to service_role;
revoke all on table retail.expenses from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.expenses to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.expenses to service_role;
revoke all on table retail.daily_stock_entries from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.daily_stock_entries to service_role;
grant INSERT, SELECT, UPDATE on table retail.daily_stock_entries to authenticated;
revoke all on table retail.low_stock from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.low_stock to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.low_stock to service_role;
revoke all on table retail.rx_monthly from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.rx_monthly to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.rx_monthly to service_role;
revoke all on sequence retail.rx_no_seq from public, anon, authenticated, service_role;
grant SELECT, UPDATE, USAGE on sequence retail.rx_no_seq to authenticated;
grant SELECT, UPDATE, USAGE on sequence retail.rx_no_seq to service_role;
revoke all on table retail.trash from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.trash to service_role;
grant SELECT on table retail.trash to authenticated;
revoke all on table retail.sales_return_lines from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.sales_return_lines to service_role;
grant SELECT on table retail.sales_return_lines to authenticated;
revoke all on table retail.sales_returns from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.sales_returns to service_role;
grant SELECT on table retail.sales_returns to authenticated;
revoke all on table retail.sales_by_channel_monthly from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.sales_by_channel_monthly to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.sales_by_channel_monthly to service_role;
revoke all on table retail.sales_returns_monthly from public, anon, authenticated, service_role;
grant INSERT, SELECT, UPDATE, DELETE on table retail.sales_returns_monthly to authenticated;
grant INSERT, SELECT, UPDATE, DELETE on table retail.sales_returns_monthly to service_role;
revoke all on function retail.adjust_stock(uuid,numeric,numeric,numeric,text,integer,retail.stock_reason,text) from public, anon, authenticated, service_role;
revoke all on function retail.delete_invoice(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.delete_sales_return(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.freeze_issued_lines() from public, anon, authenticated, service_role;
revoke all on function retail.freeze_issued_order() from public, anon, authenticated, service_role;
revoke all on function retail.guard_returned_invoice() from public, anon, authenticated, service_role;
revoke all on function retail.issue_invoice(uuid,numeric,numeric,numeric) from public, anon, authenticated, service_role;
revoke all on function retail.issue_orders_invoice(uuid,uuid[],numeric,numeric,numeric) from public, anon, authenticated, service_role;
revoke all on function retail.issue_rx_invoice(uuid,numeric,numeric,numeric) from public, anon, authenticated, service_role;
revoke all on function retail.number_rx_order() from public, anon, authenticated, service_role;
revoke all on function retail.post_daily_outgoing(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.purge_trash() from public, anon, authenticated, service_role;
revoke all on function retail.receive_powers(uuid,jsonb,numeric,numeric,text,integer,retail.stock_reason,text) from public, anon, authenticated, service_role;
revoke all on function retail.receive_range(uuid,integer,integer) from public, anon, authenticated, service_role;
revoke all on function retail.record_purchase(uuid,text,date,jsonb,text) from public, anon, authenticated, service_role;
revoke all on function retail.record_sales_return(uuid,jsonb,text) from public, anon, authenticated, service_role;
revoke all on function retail.release_daily_on_void() from public, anon, authenticated, service_role;
revoke all on function retail.release_rx_orders() from public, anon, authenticated, service_role;
revoke all on function retail.remove_rx_from_invoice(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.reopen_invoice(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.restore_trash(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.reverse_daily_outgoing(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.reverse_invoice_posting(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.set_bin_alert(uuid,numeric,numeric,numeric,text,integer) from public, anon, authenticated, service_role;
revoke all on function retail.set_rx_hold(uuid,boolean,text) from public, anon, authenticated, service_role;
revoke all on function retail.set_rx_stage(uuid,text) from public, anon, authenticated, service_role;
revoke all on function retail.set_updated_at() from public, anon, authenticated, service_role;
revoke all on function retail.trash_insert_rows(text,jsonb) from public, anon, authenticated, service_role;
revoke all on function retail.trash_ledger_entry(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.trash_order(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.trash_stock_movement(uuid) from public, anon, authenticated, service_role;
revoke all on function retail.update_ledger_entry(uuid,numeric,text,text,text) from public, anon, authenticated, service_role;
revoke all on function retail.update_purchase(uuid,uuid,text,date,jsonb,text) from public, anon, authenticated, service_role;
revoke all on function retail.update_rx_invoice_lenses(uuid,jsonb,jsonb) from public, anon, authenticated, service_role;
revoke all on function retail.void_invoice(uuid,text) from public, anon, authenticated, service_role;
grant EXECUTE on function retail.set_updated_at() to authenticated;
grant EXECUTE on function retail.set_updated_at() to service_role;
grant EXECUTE on function retail.guard_returned_invoice() to authenticated;
grant EXECUTE on function retail.guard_returned_invoice() to service_role;
grant EXECUTE on function retail.delete_invoice(uuid) to authenticated;
grant EXECUTE on function retail.delete_invoice(uuid) to service_role;
grant EXECUTE on function retail.freeze_issued_order() to authenticated;
grant EXECUTE on function retail.freeze_issued_order() to service_role;
grant EXECUTE on function retail.freeze_issued_lines() to authenticated;
grant EXECUTE on function retail.freeze_issued_lines() to service_role;
grant EXECUTE on function retail.void_invoice(uuid,text) to authenticated;
grant EXECUTE on function retail.void_invoice(uuid,text) to service_role;
grant EXECUTE on function retail.issue_invoice(uuid,numeric,numeric,numeric) to authenticated;
grant EXECUTE on function retail.issue_invoice(uuid,numeric,numeric,numeric) to service_role;
grant EXECUTE on function retail.set_bin_alert(uuid,numeric,numeric,numeric,text,integer) to authenticated;
grant EXECUTE on function retail.set_bin_alert(uuid,numeric,numeric,numeric,text,integer) to service_role;
grant EXECUTE on function retail.adjust_stock(uuid,numeric,numeric,numeric,text,integer,retail.stock_reason,text) to authenticated;
grant EXECUTE on function retail.adjust_stock(uuid,numeric,numeric,numeric,text,integer,retail.stock_reason,text) to service_role;
grant EXECUTE on function retail.receive_range(uuid,integer,integer) to authenticated;
grant EXECUTE on function retail.receive_range(uuid,integer,integer) to service_role;
grant EXECUTE on function retail.receive_powers(uuid,jsonb,numeric,numeric,text,integer,retail.stock_reason,text) to authenticated;
grant EXECUTE on function retail.receive_powers(uuid,jsonb,numeric,numeric,text,integer,retail.stock_reason,text) to service_role;
grant EXECUTE on function retail.record_purchase(uuid,text,date,jsonb,text) to authenticated;
grant EXECUTE on function retail.record_purchase(uuid,text,date,jsonb,text) to service_role;
grant EXECUTE on function retail.number_rx_order() to authenticated;
grant EXECUTE on function retail.number_rx_order() to service_role;
grant EXECUTE on function retail.release_rx_orders() to authenticated;
grant EXECUTE on function retail.release_rx_orders() to service_role;
grant EXECUTE on function retail.reverse_invoice_posting(uuid) to authenticated;
grant EXECUTE on function retail.reverse_invoice_posting(uuid) to service_role;
grant EXECUTE on function retail.post_daily_outgoing(uuid) to authenticated;
grant EXECUTE on function retail.post_daily_outgoing(uuid) to service_role;
grant EXECUTE on function retail.trash_insert_rows(text,jsonb) to service_role;
grant EXECUTE on function retail.issue_orders_invoice(uuid,uuid[],numeric,numeric,numeric) to authenticated;
grant EXECUTE on function retail.issue_orders_invoice(uuid,uuid[],numeric,numeric,numeric) to service_role;
grant EXECUTE on function retail.release_daily_on_void() to authenticated;
grant EXECUTE on function retail.release_daily_on_void() to service_role;
grant EXECUTE on function retail.reverse_daily_outgoing(uuid) to authenticated;
grant EXECUTE on function retail.reverse_daily_outgoing(uuid) to service_role;
grant EXECUTE on function retail.record_sales_return(uuid,jsonb,text) to authenticated;
grant EXECUTE on function retail.record_sales_return(uuid,jsonb,text) to service_role;
grant EXECUTE on function retail.delete_sales_return(uuid) to authenticated;
grant EXECUTE on function retail.delete_sales_return(uuid) to service_role;
grant EXECUTE on function retail.restore_trash(uuid) to authenticated;
grant EXECUTE on function retail.restore_trash(uuid) to service_role;
grant EXECUTE on function retail.purge_trash() to authenticated;
grant EXECUTE on function retail.purge_trash() to service_role;
grant EXECUTE on function retail.trash_order(uuid) to authenticated;
grant EXECUTE on function retail.trash_order(uuid) to service_role;
grant EXECUTE on function retail.trash_stock_movement(uuid) to authenticated;
grant EXECUTE on function retail.trash_stock_movement(uuid) to service_role;
grant EXECUTE on function retail.set_rx_hold(uuid,boolean,text) to authenticated;
grant EXECUTE on function retail.set_rx_hold(uuid,boolean,text) to service_role;
grant EXECUTE on function retail.set_rx_stage(uuid,text) to authenticated;
grant EXECUTE on function retail.set_rx_stage(uuid,text) to service_role;
grant EXECUTE on function retail.remove_rx_from_invoice(uuid) to authenticated;
grant EXECUTE on function retail.remove_rx_from_invoice(uuid) to service_role;
grant EXECUTE on function retail.trash_ledger_entry(uuid) to authenticated;
grant EXECUTE on function retail.trash_ledger_entry(uuid) to service_role;
grant EXECUTE on function retail.update_purchase(uuid,uuid,text,date,jsonb,text) to authenticated;
grant EXECUTE on function retail.update_purchase(uuid,uuid,text,date,jsonb,text) to service_role;
grant EXECUTE on function retail.update_ledger_entry(uuid,numeric,text,text,text) to authenticated;
grant EXECUTE on function retail.update_ledger_entry(uuid,numeric,text,text,text) to service_role;
grant EXECUTE on function retail.reopen_invoice(uuid) to authenticated;
grant EXECUTE on function retail.reopen_invoice(uuid) to service_role;
grant EXECUTE on function retail.issue_rx_invoice(uuid,numeric,numeric,numeric) to authenticated;
grant EXECUTE on function retail.issue_rx_invoice(uuid,numeric,numeric,numeric) to service_role;
grant EXECUTE on function retail.update_rx_invoice_lenses(uuid,jsonb,jsonb) to authenticated;
grant EXECUTE on function retail.update_rx_invoice_lenses(uuid,jsonb,jsonb) to service_role;

comment on column retail.products.list_price is 'Sale price before any customer discount.';
comment on column retail.products.purchase_price is 'What we pay for it. list_price is what we sell it for; the difference is margin.';
comment on column retail.orders.previous_balance is 'Customer account balance immediately before this invoice was posted. Frozen at issue.';
comment on column retail.orders.closing_balance is 'previous_balance + amount_incl_tax. Frozen at issue.';
comment on column retail.products.alert_qty is 'Warn when any power in the range is at or below this. NULL = no range-wide alert.';
comment on column retail.products.lens_sign is 'plus / minus lens. Drives placeholders and the order the power grid is laid out in.';
comment on column retail.products.is_rx is 'Made to order per prescription (RX). Never stocked; lines track the lab job instead.';
comment on column retail.order_lines.unit_cost is 'What one unit cost us (RX: the lab price). Never printed on the invoice.';
comment on column retail.order_lines.rx_status is 'RX lines only: ordered from the lab, or received back. NULL for everything else.';
comment on column retail.orders.is_rx is 'An RX order: lenses made to prescription by a lab. Its lines never touch stock.';
comment on column retail.orders.billed_in is 'RX order only: the combined invoice it was billed on.';
comment on column retail.orders.combines_rx is 'A combined RX invoice: its lines are copies of the RX orders billed in it.';
comment on column retail.orders.lab_order_no is 'RX only: the order/reference number assigned by the external lab.';
comment on column retail.orders.is_daily is 'A daily order: invoiced from the daily stock register, not the stock bins.';
comment on column retail.order_lines.stock_source is 'normal deducts from stock_bins; daily deducts from daily_stock_entries.';
comment on column retail.orders.reserved_invoice_no is 'Invoice number kept while an issued invoice is reopened for editing; reused when it is issued again.';
comment on column retail.orders.reserved_issued_at is 'Original issue time kept while an invoice is reopened; restored when it is issued again.';
comment on column retail.orders.combines_orders is 'An invoice made from several saved normal/daily orders; its lines are copies of theirs.';
comment on column retail.daily_stock_postings.auto_received is 'Quantity this posting added to received_qty because the register did not hold enough.';
comment on column retail.order_lines.patient_name is 'The patient this lens pair is for. Printed in front of the pair; null when not given.';
comment on column retail.orders.rx_on_hold is 'RX order only: held at the lab. The reason is written into notes.';
comment on column retail.orders.rx_coating is 'RX only: the lens coating, printed on the lens sticker (for example NIGHT VISION).';


insert into retail.counters (name, next_value) values ('invoice_no', 1);

commit;
