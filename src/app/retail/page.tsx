import type { Metadata } from "next";
import Link from "next/link";
import { ShopPageHeader } from "@/features/shop/layout/ShopPageHeader";
import { RetailMetric } from "@/features/retail/components/RetailMetric";
import { RetailStatusBadge } from "@/features/retail/components/RetailStatusBadge";
import {
  formatDate,
  formatDateTime,
  formatPkr,
  todayInKarachi,
} from "@/lib/format";
import { getRetailDashboard } from "@/services/retail/dashboard.service";

export const metadata: Metadata = { title: "Dashboard" };

export default async function RetailDashboardPage() {
  const data = await getRetailDashboard();

  return (
    <div className="mx-auto max-w-6xl">
      <ShopPageHeader
        eyebrow={`Retail · ${formatDate(todayInKarachi())}`}
        title="Today"
      />

      <section
        aria-label="Key figures"
        className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <RetailMetric
          label="Sales today"
          value={formatPkr(data.salesToday)}
          detail={`${data.invoicesToday} invoice${data.invoicesToday === 1 ? "" : "s"} issued`}
        />
        <RetailMetric
          label="Cash today"
          value={formatPkr(data.cashToday)}
          detail="Payments received"
        />
        <RetailMetric
          label="Owed to you"
          value={formatPkr(data.owedTotal)}
          detail={`${data.customersOwing} customer${data.customersOwing === 1 ? "" : "s"}`}
        />
        <RetailMetric
          label="Running low"
          value={String(data.lowStockCount)}
          detail="Stock at or below reorder level"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="recent-orders"
          className="rounded-xl bg-white p-4 ring-1 ring-black/5"
        >
          <h2 id="recent-orders" className="mb-3 text-lg font-semibold">
            Recent orders
          </h2>
          {data.recentOrders.length === 0 ? (
            <p className="text-navy-500 text-sm">No orders yet.</p>
          ) : (
            <ul className="divide-y divide-black/5">
              {data.recentOrders.map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/retail/orders/${order.id}`}
                      className="font-medium hover:underline"
                    >
                      Order #{order.order_no}
                      {order.invoice_no !== null &&
                        ` · Invoice #${order.invoice_no}`}
                    </Link>
                    <p className="text-navy-500 truncate text-xs">
                      {order.bill_to_shop ??
                        order.bill_to_name ??
                        "No customer"}{" "}
                      · {formatDateTime(order.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm tabular-nums">
                      {order.amount_incl_tax !== null
                        ? formatPkr(order.amount_incl_tax)
                        : ""}
                    </span>
                    <RetailStatusBadge
                      status={order.status}
                      issued_at={order.issued_at}
                      voided_at={order.voided_at}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="owing"
          className="rounded-xl bg-white p-4 ring-1 ring-black/5"
        >
          <h2 id="owing" className="mb-3 text-lg font-semibold">
            Owing
          </h2>
          {data.owingCustomers.length === 0 ? (
            <p className="text-navy-500 text-sm">Nobody owes anything.</p>
          ) : (
            <ul className="divide-y divide-black/5">
              {data.owingCustomers.map((row) => (
                <li
                  key={row.customer_id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/retail/customers/${row.customer_id}`}
                      className="font-medium hover:underline"
                    >
                      {row.shop_name}
                    </Link>
                    <p className="text-navy-500 truncate text-xs">
                      {row.customer_name} · {row.area}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {formatPkr(row.balance)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
