import "server-only";

import { requireUser } from "@/server/shop/dal";
import {
  monthRange,
  type CommissionKind,
  type CommissionOrder,
} from "@/features/shop/commission/commission";
import { describePostgresError } from "@/services/shop/errors";

/**
 * Every invoiced stock and RX order in one Karachi month, each counted once.
 *
 * An order is invoiced in one of two ways:
 * - on its own: it carries its invoice number and issue date;
 * - combined: it is billed into a combined invoice, and the invoice carries
 *   the number and date.
 * Combined invoice rows are containers for those orders, so they are not
 * counted themselves. Voided and cancelled orders are left out.
 */
export async function listCommissionOrders(
  month: string,
): Promise<CommissionOrder[]> {
  const { supabase } = await requireUser();
  const { from, to } = monthRange(month);

  const direct = await supabase
    .from("orders")
    .select("id, is_rx, invoice_no, issued_at, bill_to_shop")
    .is("voided_at", null)
    .is("billed_in", null)
    .eq("combines_orders", false)
    .eq("combines_rx", false)
    .neq("status", "cancelled")
    .gte("issued_at", from)
    .lt("issued_at", to);
  if (direct.error) {
    throw new Error(describePostgresError(direct.error, "load commission orders"));
  }

  const billed = await supabase
    .from("orders")
    .select("id, is_rx, billed_in, bill_to_shop")
    .is("voided_at", null)
    .not("billed_in", "is", null)
    .eq("combines_orders", false)
    .eq("combines_rx", false)
    .neq("status", "cancelled");
  if (billed.error) {
    throw new Error(describePostgresError(billed.error, "load commission orders"));
  }

  const invoiceIds = [...new Set((billed.data ?? []).map((o) => o.billed_in))].filter(
    (id): id is string => id !== null,
  );
  const invoices =
    invoiceIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("orders")
          .select("id, invoice_no, issued_at")
          .in("id", invoiceIds)
          .is("voided_at", null)
          .gte("issued_at", from)
          .lt("issued_at", to);
  if (invoices.error) {
    throw new Error(describePostgresError(invoices.error, "load commission orders"));
  }

  const invoiceById = new Map(
    (invoices.data ?? []).map((invoice) => [invoice.id, invoice]),
  );

  const fromDirect = (direct.data ?? []).map((order): CommissionOrder => ({
    id: order.id,
    kind: kindOf(order.is_rx),
    invoiceNo: order.invoice_no,
    invoicedAt: order.issued_at ?? from,
    shopName: order.bill_to_shop ?? "—",
  }));

  const fromCombined = (billed.data ?? []).flatMap((order): CommissionOrder[] => {
    const invoice = order.billed_in ? invoiceById.get(order.billed_in) : undefined;
    if (!invoice || !invoice.issued_at) return [];
    return [
      {
        id: order.id,
        kind: kindOf(order.is_rx),
        invoiceNo: invoice.invoice_no,
        invoicedAt: invoice.issued_at,
        shopName: order.bill_to_shop ?? "—",
      },
    ];
  });

  return [...fromDirect, ...fromCombined].sort((a, b) =>
    a.invoicedAt.localeCompare(b.invoicedAt),
  );
}

function kindOf(isRx: boolean): CommissionKind {
  return isRx ? "rx" : "stock";
}
