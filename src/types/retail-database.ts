/**
 * Shape of the retail schema the `/retail` dashboard reads.
 *
 * Mirrors `supabase/retail/0001_retail_schema.sql`, and only the tables and
 * views the retail pages query. Hand-written for now. Once the script has run
 * on the project, regenerate the full type from the `retail` schema and replace
 * this file, rather than extending it by hand.
 *
 * `numeric` columns arrive as JS numbers through PostgREST.
 */

export type RetailOrderStatus =
  "created" | "dispatched" | "delivered" | "cancelled";
export type RetailLedgerEntryType = "invoice" | "payment" | "adjustment";

export type RetailCustomerRow = {
  id: string;
  customer_name: string;
  shop_name: string;
  area: string;
  address: string;
  phone: string;
  phone_alt: string | null;
  ntn: string | null;
  strn: string | null;
  opening_balance: number;
  opening_balance_date: string;
  notes: string | null;
  deleted_at: string | null;
};

export type RetailOrderRow = {
  id: string;
  order_no: number;
  invoice_no: number | null;
  status: RetailOrderStatus;
  bill_to_customer_id: string;
  bill_to_name: string | null;
  bill_to_shop: string | null;
  bill_to_address: string | null;
  bill_to_phone: string | null;
  deliver_to_address: string | null;
  delivery_note: string | null;
  issued_at: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  invoice_amount: number | null;
  discount_amount: number | null;
  freight_charge: number;
  net_amount: number | null;
  gst_amount: number | null;
  additional_tax_amount: number | null;
  amount_incl_tax: number | null;
  notes: string | null;
};

export type RetailOrderLineRow = {
  id: string;
  order_id: string;
  line_no: number;
  product_name: string;
  eye: "R" | "L" | null;
  sph: number | null;
  cyl: number | null;
  ax: number | null;
  add_power: number | null;
  quantity: number;
  unit_price: number;
  discount_pct: number;
  line_total: number;
};

export type RetailLedgerEntryRow = {
  id: string;
  customer_id: string;
  entry_date: string;
  entry_type: RetailLedgerEntryType;
  amount: number;
  order_id: string | null;
  payment_method: string | null;
  memo: string | null;
  created_at: string;
};

export type RetailCustomerBalanceRow = {
  customer_id: string;
  customer_name: string;
  shop_name: string;
  area: string;
  phone: string;
  opening_balance: number;
  invoiced: number;
  paid: number;
  adjustments: number;
  balance: number;
};

export type RetailLowStockRow = {
  bin_id: string;
  product_id: string;
  sku: string | null;
  name: string;
  category: string;
  sph: number | null;
  qty_on_hand: number;
  reorder_level: number;
  shortfall: number;
};

export type RetailCustomerStatementRow = {
  customer_id: string;
  entry_date: string;
  kind: string;
  entry_id: string | null;
  invoice_no: number | null;
  description: string;
  debit: number | null;
  credit: number | null;
  amount: number;
  running_balance: number;
};

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

type View<Row> = {
  Row: Row;
  Relationships: [];
};

/** Supabase client typing for the `retail` schema. */
export type RetailDatabase = {
  retail: {
    Tables: {
      customers: Table<RetailCustomerRow>;
      orders: Table<RetailOrderRow>;
      order_lines: Table<RetailOrderLineRow>;
      ledger_entries: Table<RetailLedgerEntryRow>;
    };
    Views: {
      customer_balances: View<RetailCustomerBalanceRow>;
      low_stock: View<RetailLowStockRow>;
      customer_statement: View<RetailCustomerStatementRow>;
    };
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
