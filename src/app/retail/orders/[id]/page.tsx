import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ShopPageHeader } from "@/features/shop/layout/ShopPageHeader";
import { RetailStatusBadge } from "@/features/retail/components/RetailStatusBadge";
import { formatDateTime, formatPkr } from "@/lib/format";
import { getRetailOrder } from "@/services/retail/orders.service";

export const metadata: Metadata = { title: "Order" };

export default async function RetailOrderPage({
  params,
}: PageProps<"/retail/orders/[id]">) {
  const { id } = await params;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) notFound();

  const detail = await getRetailOrder(parsed.data);
  if (!detail) notFound();

  const { order, lines } = detail;
  const title =
    order.invoice_no !== null
      ? `Invoice #${order.invoice_no}`
      : `Order #${order.order_no}`;

  return (
    <div className="mx-auto max-w-4xl">
      <ShopPageHeader
        eyebrow={`Order #${order.order_no}`}
        title={title}
        actions={
          <Link href="/retail" className="text-accent-600 text-sm font-medium">
            Back to dashboard
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <RetailStatusBadge
          status={order.status}
          issued_at={order.issued_at}
          voided_at={order.voided_at}
        />
        <span className="text-navy-500 text-sm">
          Created {formatDateTime(order.created_at)}
        </span>
        {order.issued_at && (
          <span className="text-navy-500 text-sm">
            Issued {formatDateTime(order.issued_at)}
          </span>
        )}
      </div>

      <section
        aria-labelledby="customer"
        className="mb-6 rounded-xl bg-white p-4 ring-1 ring-black/5"
      >
        <h2 id="customer" className="mb-2 text-lg font-semibold">
          Customer
        </h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-navy-500">Shop</dt>
            <dd>{order.bill_to_shop ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-navy-500">Name</dt>
            <dd>{order.bill_to_name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-navy-500">Phone</dt>
            <dd>{order.bill_to_phone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-navy-500">Address</dt>
            <dd>{order.bill_to_address ?? "—"}</dd>
          </div>
        </dl>
        <Link
          href={`/retail/customers/${order.bill_to_customer_id}`}
          className="text-accent-600 mt-3 inline-block text-sm font-medium"
        >
          View customer statement
        </Link>
      </section>

      <section
        aria-labelledby="lines"
        className="mb-6 overflow-x-auto rounded-xl bg-white ring-1 ring-black/5"
      >
        <h2 id="lines" className="px-4 pt-4 text-lg font-semibold">
          Items
        </h2>
        {lines.length === 0 ? (
          <p className="text-navy-500 p-4 text-sm">No items on this order.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-navy-500 text-left text-xs uppercase">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  Item
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Eye
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  SPH / CYL / AX / ADD
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Qty
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Price
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id} className="border-t border-black/5">
                  <td className="px-4 py-2">{line.product_name}</td>
                  <td className="px-4 py-2">{line.eye ?? "—"}</td>
                  <td className="px-4 py-2 tabular-nums">
                    {[line.sph, line.cyl, line.ax, line.add_power]
                      .map((value) => (value === null ? "—" : String(value)))
                      .join(" / ")}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {line.quantity}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {formatPkr(line.unit_price)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {formatPkr(line.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section
        aria-labelledby="totals"
        className="rounded-xl bg-white p-4 ring-1 ring-black/5"
      >
        <h2 id="totals" className="mb-2 text-lg font-semibold">
          Totals
        </h2>
        <dl className="grid gap-1 text-sm sm:ml-auto sm:max-w-xs">
          <div className="flex justify-between">
            <dt className="text-navy-500">Items</dt>
            <dd className="tabular-nums">
              {order.invoice_amount === null
                ? "—"
                : formatPkr(order.invoice_amount)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-navy-500">Discount</dt>
            <dd className="tabular-nums">
              {order.discount_amount === null
                ? "—"
                : formatPkr(order.discount_amount)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-navy-500">Freight</dt>
            <dd className="tabular-nums">{formatPkr(order.freight_charge)}</dd>
          </div>
          <div className="flex justify-between font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">
              {order.amount_incl_tax === null
                ? "—"
                : formatPkr(order.amount_incl_tax)}
            </dd>
          </div>
        </dl>
        {order.voided_at && (
          <p className="mt-4 text-sm text-amber-800">
            Void on {formatDateTime(order.voided_at)}
            {order.void_reason ? `: ${order.void_reason}` : ""}
          </p>
        )}
      </section>
    </div>
  );
}
