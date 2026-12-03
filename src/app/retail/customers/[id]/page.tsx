import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ShopPageHeader } from "@/features/shop/layout/ShopPageHeader";
import { RetailMetric } from "@/features/retail/components/RetailMetric";
import { formatDate, formatPkr } from "@/lib/format";
import { getRetailCustomer } from "@/services/retail/customers.service";

export const metadata: Metadata = { title: "Customer" };

export default async function RetailCustomerPage({
  params,
}: PageProps<"/retail/customers/[id]">) {
  const { id } = await params;
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) notFound();

  const detail = await getRetailCustomer(parsed.data);
  if (!detail) notFound();

  const { customer, balance, statement } = detail;

  return (
    <div className="mx-auto max-w-4xl">
      <ShopPageHeader
        eyebrow={customer.area}
        title={customer.shop_name}
        description={`${customer.customer_name} · ${customer.phone}`}
        actions={
          <Link href="/retail" className="text-accent-600 text-sm font-medium">
            Back to dashboard
          </Link>
        }
      />

      <section
        aria-label="Balance"
        className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <RetailMetric
          label="Balance"
          value={formatPkr(balance.balance)}
          detail={balance.balance > 0 ? "Owed to you" : "Settled"}
        />
        <RetailMetric label="Invoiced" value={formatPkr(balance.invoiced)} />
        <RetailMetric label="Paid" value={formatPkr(balance.paid)} />
        <RetailMetric
          label="Adjustments"
          value={formatPkr(balance.adjustments)}
        />
      </section>

      <section
        aria-labelledby="statement"
        className="overflow-x-auto rounded-xl bg-white ring-1 ring-black/5"
      >
        <h2 id="statement" className="px-4 pt-4 text-lg font-semibold">
          Statement
        </h2>
        {statement.length === 0 ? (
          <p className="text-navy-500 p-4 text-sm">No entries yet.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-navy-500 text-left text-xs uppercase">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  Date
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Description
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Debit
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Credit
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Balance
                </th>
              </tr>
            </thead>
            <tbody>
              {statement.map((row, index) => (
                <tr
                  key={`${row.kind}-${row.entry_id ?? index}`}
                  className="border-t border-black/5"
                >
                  <td className="px-4 py-2">{formatDate(row.entry_date)}</td>
                  <td className="px-4 py-2">
                    {row.entry_id &&
                    row.kind === "invoice" &&
                    row.invoice_no !== null ? (
                      <span>Invoice #{row.invoice_no}</span>
                    ) : (
                      row.description
                    )}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {row.debit ? formatPkr(row.debit) : ""}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {row.credit ? formatPkr(row.credit) : ""}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {formatPkr(row.running_balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
