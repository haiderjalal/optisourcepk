import { StatusBadge } from "@/retail/components/shared/StatusBadge";
import { PAYMENT_METHODS } from "@/retail/constants/app";
import { DueLabel } from "@/retail/features/orders/components/DueLabel";
import { RxView } from "@/retail/features/orders/components/RxView";
import { StatusTrack } from "@/retail/features/orders/components/StatusTrack";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { balanceOf, paidOf } from "@/retail/features/offline/snapshotViews";
import { formatDate, formatInstant, formatMoney } from "@/retail/lib/format";

import { OfflineNotice } from "@/retail/features/offline/components/OfflineNotice";
import { OfflineOrderActions } from "@/retail/features/offline/components/OfflineOrderActions";

import type { OfflineShop } from "@/retail/features/offline/types";
import type { RxSource } from "@/retail/types/domain";

const RX_SOURCE_LABEL: Record<RxSource, string> = {
  own: "Customer's own prescription",
  tested: "Eye test in shop",
  none: "No prescription",
};

export function OfflineOrderDetail({
  shop,
  orderId,
}: {
  shop: OfflineShop;
  orderId: string;
}) {
  const { snapshot, today } = shop;
  const { settings } = snapshot;
  const order = snapshot.orders.find((o) => o.id === orderId);
  if (!order) {
    return (
      <OfflineNotice
        title="Order not found"
        message="This order is not in the offline copy on this device."
      />
    );
  }

  const money = (n: number) => formatMoney(n, settings.currency);
  const paid = paidOf(order);
  const balance = balanceOf(order);

  return (
    <div className="space-y-5">
      <a
        href={offlineHref("/orders")}
        className="text-retail-muted-foreground text-sm font-medium underline-offset-4 hover:underline"
      >
        Back to orders
      </a>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-retail-muted-foreground mb-1 text-sm font-medium">
            Booked {formatDate(order.order_date)}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-retail-heading text-3xl font-bold">
              Order <span className="font-retail-mono">#{order.order_no}</span>
            </h1>
            <StatusBadge status={order.status} />
          </div>
        </div>
        <p className="text-retail-muted-foreground text-sm">
          Customer:{" "}
          <span className="text-retail-foreground font-medium">
            {order.customer.name}
          </span>{" "}
          <span className="font-retail-mono">{order.customer.phone}</span>
        </p>
      </div>

      <section
        aria-label="Progress"
        className="card-surface space-y-4 p-5 sm:p-6"
      >
        <StatusTrack status={order.status} lensSource={order.lens_source} />
        <div className="text-retail-muted-foreground flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span>
            Delivery:{" "}
            {order.delivery_date ? formatDate(order.delivery_date) : "Not set"}
          </span>
          {order.status !== "delivered" && order.status !== "cancelled" && (
            <DueLabel date={order.delivery_date} today={today} />
          )}
          {order.delivered_at && (
            <span>
              Delivered {formatInstant(order.delivered_at, settings.timezone)}
            </span>
          )}
          {order.lab_name && <span>Lab: {order.lab_name}</span>}
        </div>
      </section>

      <section
        aria-labelledby="offline-items"
        className="card-surface overflow-hidden"
      >
        <h2
          id="offline-items"
          className="font-retail-heading border-b px-5 py-3 text-lg font-semibold"
        >
          Items
        </h2>
        <ul className="divide-y">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">
                  {item.description}
                </span>
                <span className="text-retail-muted-foreground font-retail-mono text-xs">
                  {item.qty} × {money(item.price)}
                </span>
              </span>
              <span className="font-retail-mono shrink-0 font-semibold">
                {money(item.qty * item.price)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1.5 border-t px-5 py-4 text-sm">
          <Row label="Subtotal" value={money(order.subtotal)} />
          {order.discount > 0 && (
            <Row label="Discount" value={`-${money(order.discount)}`} />
          )}
          <Row label="Total" value={money(order.total)} strong />
          <Row label="Paid" value={money(paid)} />
          <Row
            label="Balance"
            value={money(balance)}
            strong={balance > 0}
            tone={balance > 0 ? "attention" : undefined}
          />
        </dl>
      </section>

      <OfflineOrderActions
        orderId={order.id}
        status={order.status}
        balance={balance}
        currency={settings.currency}
      />

      {order.payments.length > 0 && (
        <section
          aria-labelledby="offline-payments"
          className="card-surface overflow-hidden"
        >
          <h2
            id="offline-payments"
            className="font-retail-heading border-b px-5 py-3 text-lg font-semibold"
          >
            Payments
          </h2>
          <ul className="divide-y text-sm">
            {order.payments.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between px-5 py-3"
              >
                <span>
                  {formatDate(p.paid_on)} · {PAYMENT_METHODS[p.method]}
                </span>
                <span className="font-retail-mono font-semibold">
                  {money(p.amount)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-labelledby="offline-rx"
        className="card-surface space-y-3 p-5"
      >
        <h2
          id="offline-rx"
          className="font-retail-heading text-lg font-semibold"
        >
          Prescription
        </h2>
        <p className="text-retail-muted-foreground text-sm">
          {RX_SOURCE_LABEL[order.rx_source]}
        </p>
        {order.rx && <RxView rx={order.rx} />}
        {(order.prescribed_by || order.checked_by) && (
          <p className="text-retail-muted-foreground text-sm">
            {order.prescribed_by && <>Prescribed by {order.prescribed_by}. </>}
            {order.checked_by && <>Checked by {order.checked_by}.</>}
          </p>
        )}
      </section>

      {order.remarks && (
        <section aria-labelledby="offline-remarks" className="card-surface p-5">
          <h2
            id="offline-remarks"
            className="font-retail-heading mb-2 text-lg font-semibold"
          >
            Remarks
          </h2>
          <p className="text-sm whitespace-pre-line">{order.remarks}</p>
        </section>
      )}

      <p className="text-retail-muted-foreground text-xs">
        Invoices, WhatsApp messages and status changes need a connection.
      </p>
    </div>
  );
}

function Row({
  label,
  value,
  strong = false,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: "attention";
}) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-retail-muted-foreground">{label}</dt>
      <dd
        className={
          tone === "attention"
            ? "font-retail-mono font-semibold text-amber-700"
            : strong
              ? "font-retail-mono font-semibold"
              : "font-retail-mono"
        }
      >
        {value}
      </dd>
    </div>
  );
}
