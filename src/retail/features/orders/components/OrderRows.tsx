import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";

import { StatusBadge } from "@/retail/components/shared/StatusBadge";
import { DueLabel } from "@/retail/features/orders/components/DueLabel";
import { FollowUpActions } from "@/retail/features/orders/components/FollowUpActions";
import type { FollowUpSchedule } from "@/retail/features/orders/followUp";
import { formatDate, formatMoney } from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

import type { OrderListRow } from "@/retail/types/domain";

/** A delivered order's after-delivery follow-up, ready to send from the list. */
export interface OrderFollowUp {
  schedule: FollowUpSchedule;
  /** wa.me link carrying the follow-up message. */
  whatsappLink: string;
}

interface OrderRowsProps {
  rows: OrderListRow[];
  currency: string;
  today: string;
  /** Show how soon delivery is due instead of the booking date. */
  showDue?: boolean;
  /** Follow-up state for delivered orders, keyed by order id. */
  followUps?: Map<string, OrderFollowUp>;
}

export function OrderRows({
  rows,
  currency,
  today,
  showDue = false,
  followUps,
}: OrderRowsProps) {
  return (
    <ul className="stagger divide-y">
      {rows.map((o) => {
        const open = o.status !== "delivered" && o.status !== "cancelled";
        const followUp = followUps?.get(o.id);
        return (
          <li key={o.id} className="flex flex-col sm:flex-row sm:items-center">
            <Link
              href={`/retail/orders/${o.id}`}
              className="group hover:bg-retail-muted/60 grid min-w-0 flex-1 grid-cols-[4.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors sm:grid-cols-[4.75rem_minmax(0,1fr)_7rem_7.5rem_1rem] sm:px-5"
            >
              <span className="font-retail-mono text-sm font-semibold">
                #{o.order_no}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {o.customer_name}
                </span>
                <span className="font-retail-mono text-retail-muted-foreground block text-xs">
                  {o.customer_phone}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1 sm:items-start">
                <StatusBadge status={o.status} />
                {showDue && open ? (
                  <DueLabel date={o.delivery_date} today={today} />
                ) : (
                  <span className="text-retail-muted-foreground text-xs">
                    {formatDate(o.order_date, true)}
                  </span>
                )}
              </span>
              <span className="col-start-2 text-sm sm:col-start-auto sm:text-right">
                <span className="font-semibold">
                  {formatMoney(o.total, currency)}
                </span>
                {o.balance > 0 && o.status !== "cancelled" && (
                  <span className="text-retail-status-pending block text-xs font-semibold">
                    {formatMoney(o.balance, currency)} due
                  </span>
                )}
              </span>
              <ChevronRightIcon className="text-retail-muted-foreground hidden size-4 transition-transform group-hover:translate-x-0.5 sm:block" />
            </Link>

            {followUps && (
              /*
               * Kept outside the link so its buttons work on their own. On
               * desktop the cell always takes its width, so rows stay aligned
               * even when some orders have no follow-up.
               */
              <div
                className={cn(
                  "px-4 pb-3 sm:w-72 sm:shrink-0 sm:pr-5 sm:pb-0",
                  !followUp && "hidden sm:block",
                )}
              >
                {followUp && (
                  <FollowUpCell orderId={o.id} followUp={followUp} />
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FollowUpCell({
  orderId,
  followUp,
}: {
  orderId: string;
  followUp: OrderFollowUp;
}) {
  const { schedule, whatsappLink } = followUp;

  if (schedule.due) {
    return (
      <div className="flex flex-col items-start gap-1.5">
        <span className="text-retail-success text-xs font-semibold">
          Follow-up due
        </span>
        <FollowUpActions
          orderId={orderId}
          whatsappLink={whatsappLink}
          size="default"
          allowSkip
        />
      </div>
    );
  }

  if (schedule.daysUntil === null) {
    return (
      <span className="text-retail-muted-foreground text-xs">
        Follow-ups finished
      </span>
    );
  }

  const days = schedule.daysUntil;
  return (
    <span className="text-retail-muted-foreground text-xs">
      Next follow-up in {days} day{days === 1 ? "" : "s"}
    </span>
  );
}