import type { Metadata } from "next";
import { requireUser } from "@/server/shop/dal";
import { listCommissionOrders } from "@/services/shop/commission.service";
import {
  COMMISSION_PER_ORDER,
  COMMISSION_RECIPIENT,
  currentKarachiMonth,
  isValidMonth,
  summarizeCommission,
} from "@/features/shop/commission/commission";
import { formatAmount } from "@/lib/format";
import { inputClass } from "@/components/ui/field";

export const metadata: Metadata = { title: "Commission" };

const KIND_LABEL = { stock: "Stock order", rx: "RX order" } as const;

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export default async function CommissionPage({
  searchParams,
}: PageProps<"/shop/commission">) {
  await requireUser();

  const params = await searchParams;
  const requested = typeof params.month === "string" ? params.month : "";
  const month = isValidMonth(requested) ? requested : currentKarachiMonth();

  const orders = await listCommissionOrders(month);
  const summary = summarizeCommission(orders);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-accent-600">Accounts</p>
          <h1 className="mt-2 text-2xl font-bold">Commission</h1>
          <p className="text-navy-500 mt-2 max-w-prose text-sm">
            {formatAmount(COMMISSION_PER_ORDER)} for each invoiced stock order
            and each invoiced RX order, for {COMMISSION_RECIPIENT}. Orders are
            counted in the month their invoice was issued.
          </p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-sm">
            <span className="text-navy-600 mb-1 block font-medium">Month</span>
            <input
              type="month"
              name="month"
              defaultValue={month}
              className={inputClass}
            />
          </label>
          <button
            type="submit"
            className="bg-accent-600 hover:bg-accent-700 inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-white transition-colors"
          >
            Show
          </button>
        </form>
      </div>

      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Commission" value={formatAmount(summary.amount)} emphasis />
        <Stat label="Invoiced orders" value={String(summary.orderCount)} />
        <Stat label="Stock orders" value={String(summary.stockCount)} />
        <Stat label="RX orders" value={String(summary.rxCount)} />
      </dl>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-mist-300 bg-white/60 px-6 py-14 text-center">
          <h2 className="font-semibold">No invoiced orders this month.</h2>
          <p className="text-navy-500 mx-auto mt-2 max-w-sm text-sm">
            Orders appear here once their invoice is issued.
          </p>
        </div>
      ) : (
        <section className="shadow-lift overflow-hidden rounded-2xl bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <caption className="sr-only">
                Invoiced orders for {COMMISSION_RECIPIENT}, {month}
              </caption>
              <thead>
                <tr className="text-navy-500 bg-mist-100 text-left text-xs">
                  <th scope="col" className="px-4 py-2.5 font-medium">Invoiced</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Invoice</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Type</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Shop</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">Commission</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-t border-mist-200">
                    <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(order.invoicedAt)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {order.invoiceNo !== null ? `#${order.invoiceNo}` : "—"}
                    </td>
                    <td className="px-3 py-2.5">{KIND_LABEL[order.kind]}</td>
                    <td className="px-3 py-2.5">{order.shopName}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatAmount(COMMISSION_PER_ORDER)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-mist-200 bg-mist-100 font-semibold">
                  <th scope="row" colSpan={4} className="px-4 py-2.5 text-left">
                    Total for {COMMISSION_RECIPIENT}
                  </th>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatAmount(summary.amount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="shadow-lift rounded-2xl bg-white p-4">
      <dt className="text-navy-500 text-xs font-medium">{label}</dt>
      <dd className={`mt-1 font-bold tabular-nums ${emphasis ? "text-accent-700 text-xl" : "text-lg"}`}>
        {value}
      </dd>
    </div>
  );
}
