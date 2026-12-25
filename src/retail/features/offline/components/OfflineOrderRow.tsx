import { StatusBadge } from "@/retail/components/shared/StatusBadge";
import { DueLabel } from "@/retail/features/orders/components/DueLabel";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { balanceOf } from "@/retail/features/offline/snapshotViews";
import { formatMoney } from "@/retail/lib/format";

import type { SnapshotOrder } from "@/retail/features/offline/types";

interface OfflineOrderRowProps {
  order: SnapshotOrder;
  currency: string;
  today: string;
}

/** One order in an offline list. Links to the offline order page. */
export function OfflineOrderRow({
  order,
  currency,
  today,
}: OfflineOrderRowProps) {
  const balance = balanceOf(order);
  return (
    <li>
      <a
        href={offlineHref(`/orders/${order.id}`)}
        className="hover:bg-retail-muted/60 grid grid-cols-[4.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors sm:grid-cols-[4.75rem_minmax(0,1fr)_7rem_7.5rem_6rem] sm:px-5"
      >
        <span className="font-retail-mono text-sm font-semibold">
          #{order.order_no}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">
            {order.customer.name}
          </span>
          <span className="font-retail-mono text-retail-muted-foreground block text-xs">
            {order.customer.phone}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1 sm:items-start">
          <StatusBadge status={order.status} />
          <DueLabel
            date={order.delivery_date}
            today={today}
            className="hidden sm:inline"
          />
        </span>
        <span className="font-retail-mono hidden text-sm sm:block">
          {formatMoney(order.total, currency)}
        </span>
        <span
          className={
            balance > 0
              ? "font-retail-mono hidden text-right text-sm font-semibold text-amber-700 sm:block"
              : "font-retail-mono text-retail-muted-foreground hidden text-right text-sm sm:block"
          }
        >
          {balance > 0 ? `Owes ${formatMoney(balance, currency)}` : "Paid"}
        </span>
      </a>
    </li>
  );
}
