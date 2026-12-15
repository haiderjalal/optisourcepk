import Link from "next/link";
import { HeartHandshakeIcon } from "lucide-react";

import { FollowUpActions } from "@/retail/features/orders/components/FollowUpActions";
import type { FollowUpDue } from "@/retail/features/orders/queries";
import { followUpMessage } from "@/retail/features/orders/whatsapp";
import { formatInstant, whatsappLink } from "@/retail/lib/format";

interface FollowUpDueListProps {
  orders: FollowUpDue[];
  shopName: string;
  shopPhone: string | null;
  currency: string;
  countryCode: string;
  timezone: string;
}

/**
 * Delivered orders whose after-delivery check-in is due. Sending (or skipping)
 * one records it, so the order leaves this list until 15 days later.
 */
export function FollowUpDueList({
  orders,
  shopName,
  shopPhone,
  currency,
  countryCode,
  timezone,
}: FollowUpDueListProps) {
  if (orders.length === 0) return null;

  return (
    <section
      aria-labelledby="follow-up-list-heading"
      className="card-surface mb-4 overflow-hidden"
    >
      <div className="px-5 pt-5 pb-3 sm:px-6">
        <h2
          id="follow-up-list-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <HeartHandshakeIcon className="text-retail-success size-4" />
          Follow-ups due
          <span className="text-retail-muted-foreground text-sm font-normal">
            ({orders.length})
          </span>
        </h2>
        <p className="text-retail-muted-foreground text-sm">
          Delivered 15 days or more ago. Ask if the new glasses are comfortable
          and if there are any issues.
        </p>
      </div>
      <ul className="divide-y">
        {orders.map((order) => (
          <li
            key={order.id}
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
          >
            <Link
              href={`/retail/orders/${order.id}`}
              className="min-w-0 underline-offset-4 hover:underline"
            >
              <span className="font-medium">{order.customer.name}</span>
              <span className="font-retail-mono text-retail-muted-foreground ml-2 text-xs">
                {order.customer.phone}
              </span>
              <span className="text-retail-muted-foreground block text-xs">
                #{order.order_no} · delivered{" "}
                {formatInstant(order.delivered_at, timezone)}
                {order.follow_up_sent_at &&
                  ` · last sent ${formatInstant(order.follow_up_sent_at, timezone)}`}
              </span>
            </Link>
            <FollowUpActions
              orderId={order.id}
              size="default"
              whatsappLink={whatsappLink(
                order.customer.phone,
                countryCode,
                followUpMessage({
                  shopName,
                  shopPhone,
                  currency,
                  customerName: order.customer.name,
                  orderNo: order.order_no,
                }),
              )}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}