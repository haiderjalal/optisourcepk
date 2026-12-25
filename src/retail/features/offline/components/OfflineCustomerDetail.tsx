import { StatusBadge } from "@/retail/components/shared/StatusBadge";
import {
  customerBalance,
  customerOrders,
} from "@/retail/features/offline/snapshotViews";
import { OfflineNotice } from "@/retail/features/offline/components/OfflineNotice";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { formatDate, formatMoney } from "@/retail/lib/format";

import type { OfflineShop } from "@/retail/features/offline/types";

export function OfflineCustomerDetail({
  shop,
  customerId,
}: {
  shop: OfflineShop;
  customerId: string;
}) {
  const { settings, customers, orders } = shop.snapshot;
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) {
    return (
      <OfflineNotice
        title="Customer not found"
        message="This customer is not in the offline copy on this device."
      />
    );
  }

  const history = customerOrders(orders, customerId);
  const balance = customerBalance(orders, customerId);

  return (
    <div className="space-y-5">
      <a
        href={offlineHref("/customers")}
        className="text-retail-muted-foreground text-sm font-medium underline-offset-4 hover:underline"
      >
        Back to customers
      </a>

      <div>
        <h1 className="font-retail-heading text-3xl font-bold">
          {customer.name}
        </h1>
        <p className="font-retail-mono text-retail-muted-foreground mt-1 text-sm">
          {customer.phone}
        </p>
        {customer.address && (
          <p className="text-retail-muted-foreground mt-1 text-sm">
            {customer.address}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-4">
        <div className="card-surface p-4">
          <dt className="text-retail-muted-foreground text-xs font-medium">
            Orders
          </dt>
          <dd className="font-retail-mono mt-1 text-lg font-semibold">
            {history.length}
          </dd>
        </div>
        <div className="card-surface p-4">
          <dt className="text-retail-muted-foreground text-xs font-medium">
            Balance owed
          </dt>
          <dd
            className={
              balance > 0
                ? "font-retail-mono mt-1 text-lg font-semibold text-amber-700"
                : "font-retail-mono mt-1 text-lg font-semibold"
            }
          >
            {formatMoney(balance, settings.currency)}
          </dd>
        </div>
      </dl>

      <div className="card-surface overflow-hidden">
        <h2 className="font-retail-heading border-b px-5 py-3 text-lg font-semibold">
          Order history
        </h2>
        {history.length === 0 ? (
          <p className="text-retail-muted-foreground px-5 py-4 text-sm">
            No orders yet.
          </p>
        ) : (
          <ul className="divide-y">
            {history.map((o) => (
              <li key={o.id}>
                <a
                  href={offlineHref(`/orders/${o.id}`)}
                  className="hover:bg-retail-muted/60 flex items-center justify-between gap-4 px-5 py-3 text-sm transition-colors"
                >
                  <span className="min-w-0">
                    <span className="font-retail-mono block font-semibold">
                      #{o.order_no}
                    </span>
                    <span className="text-retail-muted-foreground block truncate text-xs">
                      {formatDate(o.order_date)} ·{" "}
                      {o.items.map((i) => i.description).join(", ") ||
                        "No items"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <StatusBadge status={o.status} />
                    <span className="font-retail-mono text-retail-muted-foreground mt-1 block text-xs">
                      {formatMoney(o.total, settings.currency)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
