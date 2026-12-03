import { describeRetailOrder } from "../orderStatus";
import type { RetailOrderStatus } from "@/types/retail-database";

const TONES = {
  draft: "bg-mist-200 text-navy-600",
  issued:
    "bg-accent-600/10 text-accent-700 ring-1 ring-accent-600/20 ring-inset",
  dispatched: "bg-sky-50 text-sky-700 ring-1 ring-sky-200 ring-inset",
  delivered:
    "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 ring-inset",
  void: "bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset",
} as const;

export function RetailStatusBadge(order: {
  status: RetailOrderStatus;
  issued_at: string | null;
  voided_at: string | null;
}) {
  const { label, tone } = describeRetailOrder(order);
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}
    >
      {label}
    </span>
  );
}
