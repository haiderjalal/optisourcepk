import type { RetailOrderStatus } from "@/types/retail-database";

export interface RetailOrderStatusLabel {
  label: string;
  tone: "draft" | "issued" | "dispatched" | "delivered" | "void";
}

/**
 * One plain-language status per order. "Invoiced" is not a stored status: it is
 * whether an invoice number was assigned, and a void overrides everything else.
 */
export function describeRetailOrder(order: {
  status: RetailOrderStatus;
  issued_at: string | null;
  voided_at: string | null;
}): RetailOrderStatusLabel {
  if (order.voided_at) return { label: "Void", tone: "void" };
  if (order.issued_at === null) return { label: "Draft", tone: "draft" };
  switch (order.status) {
    case "dispatched":
      return { label: "Dispatched", tone: "dispatched" };
    case "delivered":
      return { label: "Delivered", tone: "delivered" };
    case "cancelled":
      return { label: "Cancelled", tone: "void" };
    case "created":
      return { label: "Invoiced", tone: "issued" };
  }
}
