import {
  CalendarClockIcon,
  HandCoinsIcon,
  PackageIcon,
  ReceiptIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react";

import { DashboardPanel } from "@/retail/features/dashboard/components/DashboardPanel";
import { LedgerStats } from "@/retail/features/dashboard/components/LedgerStats";
import { OfflineOrderRow } from "@/retail/features/offline/components/OfflineOrderRow";
import {
  followUpsDue,
  filterOrders,
  lowStock,
  outstanding,
} from "@/retail/features/offline/snapshotViews";
import { sumTotals } from "@/retail/features/reports/totals";
import { formatDate, formatMoney, monthRange } from "@/retail/lib/format";

import type { OfflineShop } from "@/retail/features/offline/types";
import type { DailyTotal } from "@/retail/types/domain";

const ZERO_DAY: Omit<DailyTotal, "day"> = {
  sales: 0,
  orders: 0,
  collected: 0,
  expenses: 0,
};
const PREVIEW_ROWS = 8;

export function OfflineDashboard({ shop }: { shop: OfflineShop }) {
  const { snapshot, today } = shop;
  const { settings } = snapshot;
  const { start, end } = monthRange(today.slice(0, 7));
  const month = snapshot.dailyTotals.filter(
    (d) => d.day >= start && d.day <= end,
  );
  const todayTotals = month.find((d) => d.day === today) ?? {
    day: today,
    ...ZERO_DAY,
  };
  const mtd = sumTotals(month);
  const owed = outstanding(snapshot.orders);
  const open = filterOrders(snapshot.orders, { filter: "open", today }).slice(
    0,
    PREVIEW_ROWS,
  );
  const due = followUpsDue(snapshot.orders).slice(0, PREVIEW_ROWS);
  const low = lowStock(snapshot.items);
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: settings.timezone,
  }).format(new Date());

  return (
    <div className="space-y-6">
      <div>
        <p className="text-retail-muted-foreground text-sm font-medium">
          {dateLabel}
        </p>
        <h1 className="font-retail-heading text-3xl font-bold">Today</h1>
      </div>

      <LedgerStats
        currencyPrefix={`${settings.currency} `}
        items={[
          {
            label: "Sales today",
            value: todayTotals.sales,
            note: `${todayTotals.orders} order${todayTotals.orders === 1 ? "" : "s"} booked`,
            icon: TrendingUpIcon,
          },
          {
            label: "Cash in today",
            value: todayTotals.collected,
            note: "Advances and balances received",
            icon: WalletIcon,
          },
          {
            label: "Spent today",
            value: todayTotals.expenses,
            note: "Shop expenses",
            icon: ReceiptIcon,
          },
          {
            label: "Customers owe",
            value: owed.amount,
            note: `${owed.orders} order${owed.orders === 1 ? "" : "s"} with a balance`,
            icon: HandCoinsIcon,
            tone: "attention",
          },
        ]}
      />

      <DashboardPanel
        headingId="offline-month"
        title="This month"
        description={`Totals from ${formatDate(start)} to ${formatDate(end)}`}
        padded
      >
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <Figure
            label="Sales"
            value={formatMoney(mtd.sales, settings.currency)}
          />
          <Figure
            label="Collected"
            value={formatMoney(mtd.collected, settings.currency)}
          />
          <Figure
            label="Expenses"
            value={formatMoney(mtd.expenses, settings.currency)}
          />
          <Figure label="Orders" value={String(mtd.orders)} />
        </dl>
      </DashboardPanel>

      <DashboardPanel
        headingId="offline-open"
        title="Open orders"
        icon={CalendarClockIcon}
        padded={false}
      >
        {open.length === 0 ? (
          <p className="text-retail-muted-foreground px-5 pb-5 text-sm">
            No open orders.
          </p>
        ) : (
          <ul className="divide-y">
            {open.map((o) => (
              <OfflineOrderRow
                key={o.id}
                order={o}
                currency={settings.currency}
                today={today}
              />
            ))}
          </ul>
        )}
      </DashboardPanel>

      <DashboardPanel
        headingId="offline-followups"
        title="Follow-ups due"
        description="Delivered orders to check on. Send these from the app when online."
        padded={false}
      >
        {due.length === 0 ? (
          <p className="text-retail-muted-foreground px-5 pb-5 text-sm">
            No follow-ups due.
          </p>
        ) : (
          <ul className="divide-y">
            {due.map(({ order }) => (
              <li
                key={order.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <span className="min-w-0 truncate font-medium">
                  #{order.order_no} {order.customer.name}
                </span>
                <span className="font-retail-mono text-retail-muted-foreground shrink-0">
                  {order.customer.phone}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>

      <DashboardPanel
        headingId="offline-low"
        title="Low stock"
        icon={PackageIcon}
        padded={false}
      >
        {low.length === 0 ? (
          <p className="text-retail-muted-foreground px-5 pb-5 text-sm">
            Nothing is running low.
          </p>
        ) : (
          <ul className="divide-y">
            {low.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <span className="min-w-0 truncate">
                  {item.brand ? `${item.brand} ` : ""}
                  {item.name}
                </span>
                <span className="font-retail-mono shrink-0 font-semibold text-amber-700">
                  {item.qty} left
                </span>
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-retail-muted-foreground text-xs font-medium">
        {label}
      </dt>
      <dd className="font-retail-mono mt-1 text-lg font-semibold">{value}</dd>
    </div>
  );
}
