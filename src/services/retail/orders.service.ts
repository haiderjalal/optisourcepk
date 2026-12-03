import { describePostgresError } from "@/services/shop/errors";
import { requireRetailUser } from "@/server/retail/dal";
import type {
  RetailOrderLineRow,
  RetailOrderRow,
} from "@/types/retail-database";

const ORDER_COLUMNS =
  "id, order_no, invoice_no, status, bill_to_customer_id, bill_to_name, bill_to_shop, bill_to_address, bill_to_phone, deliver_to_address, delivery_note, issued_at, voided_at, void_reason, created_at, invoice_amount, discount_amount, freight_charge, net_amount, gst_amount, additional_tax_amount, amount_incl_tax, notes";

const LINE_COLUMNS =
  "id, order_id, line_no, product_name, eye, sph, cyl, ax, add_power, quantity, unit_price, discount_pct, line_total";

export interface RetailOrderDetail {
  order: RetailOrderRow;
  lines: RetailOrderLineRow[];
}

/** One retail order with its lines, or null when it does not exist. */
export async function getRetailOrder(
  orderId: string,
): Promise<RetailOrderDetail | null> {
  const { supabase } = await requireRetailUser();

  const { data: order, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error(describePostgresError(error, "load the order"));
  if (!order) return null;

  const { data: lines, error: linesError } = await supabase
    .from("order_lines")
    .select(LINE_COLUMNS)
    .eq("order_id", orderId)
    .order("line_no", { ascending: true });
  if (linesError)
    throw new Error(describePostgresError(linesError, "load the order lines"));

  return { order, lines: lines ?? [] };
}
