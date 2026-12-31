import "server-only";

import { requireUser } from "@/server/shop/dal";
import {
  monthRange,
  type CommissionKind,
  type CommissionOrder,
} from "@/features/shop/commission/commission";
import { describePostgresError } from "@/services/shop/errors";

/** An order invoiced on its own: its number and date are on the row. */
interface DirectOrderRow {
  id: string;
  is_rx: boolean;
  invoice_no: number | null;
  issued_at: string | null;
  bill_to_shop: string | null;
}

/** A combined order, with the invoice it was billed on embedded. */
interface CombinedOrderRow {
  id: string;
  is_rx: boolean;
  bill_to_shop: string | null;
  invoice: { invoice_no: number | null; issued_at: string | null } | null;
}

/**
 * Every invoiced stock and RX order in one Karachi month, each counted once.
 *
 * An order is invoiced in one of two ways:
 * - on its own: it carries its invoice number and issue date;
 * - combined: it is billed into a combined invoice (`billed_in`), and the
 *   invoice carries the number and date.
 * Combined invoice rows are containers for those orders, so they are not
 * counted themselves. Voided and cancelled orders are left out.
 *
 * Both queries filter by month in the database, so the page makes two small
 * requests instead of reading every invoice ever issued.
 */
export async function listCommissionOrders(
  month: string,
): Promise<CommissionOrder[]> {
  const { supabase } = await requireUser();
  const { from, to } = monthRange(month);

  const [direct, combined] = await Promise.all([
    supabase
      .from("orders")
      .select("id, is_rx, invoice_no, issued_at, bill_to_shop")
      .is("voided_at", null)
      .is("billed_in", null)
      .eq("combines_orders", false)
      .eq("combines_rx", false)
      .neq("status", "cancelled")
      .gte("issued_at", from)
      .lt("issued_at", to),
    supabase
      .from("orders")
      .select(
        "id, is_rx, bill_to_shop, invoice:billed_in!inner(invoice_no, issued_at)",
      )
      .not("billed_in", "is", null)
      .eq("combines_orders", false)
      .eq("combines_rx", false)
      .neq("status", "cancelled")
      .is("invoice.voided_at", null)
      .gte("invoice.issued_at", from)
      .lt("invoice.issued_at", to),
  ]);

  if (direct.error) {
    throw new Error(describePostgresError(direct.error, "load commission orders"));
  }
  if (combined.error) {
    throw new Error(describePostgresError(combined.error, "load commission orders"));
  }

  const fromDirect = ((direct.data ?? []) as DirectOrderRow[]).flatMap(
    (order): CommissionOrder[] =>
      order.issued_at === null
        ? []
        : [
            {
              id: order.id,
              kind: kindOf(order.is_rx),
              invoiceNo: order.invoice_no,
              invoicedAt: order.issued_at,
              shopName: order.bill_to_shop ?? "—",
            },
          ],
  );

  // The hand-kept types declare no `billed_in` relationship, so the embedded
  // shape is asserted here rather than inferred.
  const fromCombined = ((combined.data ?? []) as unknown as CombinedOrderRow[]).flatMap(
    (order): CommissionOrder[] =>
      order.invoice?.issued_at
        ? [
            {
              id: order.id,
              kind: kindOf(order.is_rx),
              invoiceNo: order.invoice.invoice_no,
              invoicedAt: order.invoice.issued_at,
              shopName: order.bill_to_shop ?? "—",
            },
          ]
        : [],
  );

  return [...fromDirect, ...fromCombined].sort((a, b) =>
    a.invoicedAt.localeCompare(b.invoicedAt),
  );
}

function kindOf(isRx: boolean): CommissionKind {
  return isRx ? "rx" : "stock";
}
