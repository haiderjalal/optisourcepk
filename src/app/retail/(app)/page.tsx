import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRightIcon,
  HandCoinsIcon,
  HeartHandshakeIcon,
  ReceiptIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  WalletIcon,
} from "lucide-react";

import { EmptyState } from "@/retail/components/shared/EmptyState";
import { ITEM_CATEGORIES } from "@/retail/constants/app";
import { DashboardHero } from "@/retail/features/dashboard/components/DashboardHero";
import { DashboardPanel } from "@/retail/features/dashboard/components/DashboardPanel";
import {
  LedgerStats,
  type LedgerItem,
} from "@/retail/features/dashboard/components/LedgerStats";
import { MonthSummary } from "@/retail/features/dashboard/components/MonthSummary";
import { getLowStock } from "@/retail/features/inventory/queries";
import { FollowUpActions } from "@/retail/features/orders/components/FollowUpActions";
import { OrderRows } from "@/retail/features/orders/components/OrderRows";
import {
  getOutstandingBalance,
  listFollowUpsDue,
  listOrders,
} from "@/retail/features/orders/queries";
import { followUpMessage } from "@/retail/features/orders/whatsapp";
import { getDailyTotals } from "@/retail/features/reports/queries";
import { sumTotals } from "@/retail/features/reports/totals";
import { getSettings } from "@/retail/features/settings/queries";
import {
  formatInstant,
  monthRange,
  todayIn,
  whatsappLink,
} from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

export const metadata: Metadata = { title: "Today" };

const OPEN_ON_DASHBOARD = 8;
const FOLLOW_UPS_ON_DASHBOARD = 8;

function greeting(timeZone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone,
    }).format(new Date()),
  );
  return hour < 12
    ? "Good morning"
    : hour < 17
      ? "Good afternoon"
      : "Good evening";
}

export default async function DashboardPage() {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const { start, end } = monthRange(today.slice(0, 7));

  const [month, open, outstanding, lowStock, followUps] = await Promise.all([
    getDailyTotals(start, end),
    listOrders({ status: "open", today }),
    getOutstandingBalance(),
    getLowStock(),
    listFollowUpsDue(),
  ]);

  const todayTotals = month.find((d) => d.day === today) ?? {
    sales: 0,
    orders: 0,
    collected: 0,
    expenses: 0,
  };
  const mtd = sumTotals(month);
  const cur = `${settings.currency} `;
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: settings.timezone,
  }).format(new Date());

  const ledger: LedgerItem[] = [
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
      href: "/retail/expenses",
    },
    {
      label: "Customers owe",
      value: outstanding.amount,
      note: `${outstanding.orders} order${outstanding.orders === 1 ? "" : "s"} with a balance`,
      icon: HandCoinsIcon,
      href: "/retail/orders?status=open",
      tone: "attention",
    },
  ];

  return (
    <div className="stagger space-y-6">
      <DashboardHero
        greeting={greeting(settings.timezone)}
        dateLabel={dateLabel}
        shopName={settings.shop_name}
      />

      <LedgerStats items={ledger} currencyPrefix={cur} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <DashboardPanel
          headingId="open-heading"
          title="Waiting to go out"
          description="Open orders, soonest delivery first"
          padded={false}
          action={
            <Link
              href="/retail/orders?status=open"
              className="text-retail-muted-foreground hover:text-retail-foreground group inline-flex shrink-0 items-center gap-1 text-sm font-medium transition-colors"
            >
              All
              <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          }
        >
          {open.rows.length ? (
            <OrderRows
              rows={open.rows.slice(0, OPEN_ON_DASHBOARD)}
              currency={settings.currency}
              today={today}
              showDue
            />
          ) : (
            <EmptyState title="Nothing waiting">
              Every order is delivered.{" "}
              <Link
                href="/retail/orders/new"
                className="text-retail-foreground font-medium underline underline-offset-4"
              >
                Book a new one
              </Link>
            </EmptyState>
          )}
        </DashboardPanel>

        <div className="stagger space-y-5">
          {followUps.length > 0 && (
            <DashboardPanel
              headingId="follow-ups-heading"
              title={
                <>
                  Follow-ups due
                  <span className="text-retail-muted-foreground text-sm font-normal">
                    ({followUps.length})
                  </span>
                </>
              }
              icon={HeartHandshakeIcon}
              iconClassName="text-retail-success"
              description="Ask delivered customers if their new glasses are comfortable"
            >
              <ul className="divide-y text-sm">
                {followUps.slice(0, FOLLOW_UPS_ON_DASHBOARD).map((order) => (
                  <li key={order.id} className="space-y-2 py-3">
                    <Link
                      href={`/retail/orders/${order.id}`}
                      className="block min-w-0 underline-offset-4 hover:underline"
                    >
                      <span className="font-medium">{order.customer.name}</span>
                      <span className="text-retail-muted-foreground ml-2 text-xs">
                        #{order.order_no} · delivered{" "}
                        {formatInstant(order.delivered_at, settings.timezone)}
                      </span>
                    </Link>
                    <FollowUpActions
                      orderId={order.id}
                      size="default"
                      whatsappLink={whatsappLink(
                        order.customer.phone,
                        settings.country_code,
                        followUpMessage({
                          shopName: settings.shop_name,
                          shopPhone: settings.phone,
                          currency: settings.currency,
                          customerName: order.customer.name,
                          orderNo: order.order_no,
                        }),
                      )}
                    />
                  </li>
                ))}
              </ul>
            </DashboardPanel>
          )}

          <MonthSummary
            totals={{
              sales: mtd.sales,
              expenses: mtd.expenses,
              collected: mtd.collected,
            }}
            days={month}
            start={start}
            end={end}
            today={today}
            currency={settings.currency}
          />

          {lowStock.length > 0 && (
            <DashboardPanel
              headingId="low-heading"
              title="Running low"
              icon={TriangleAlertIcon}
              iconClassName="text-retail-status-pending"
              action={
                <Link
                  href="/retail/inventory?low=1"
                  className="text-retail-muted-foreground hover:text-retail-foreground shrink-0 text-sm font-medium transition-colors"
                >
                  Restock
                </Link>
              }
            >
              <ul className="space-y-2 text-sm">
                {lowStock.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="min-w-0 truncate">
                      {[item.brand, item.name].filter(Boolean).join(" ")}
                      <span className="text-retail-muted-foreground ml-2 text-xs">
                        {ITEM_CATEGORIES[item.category]}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-retail-mono shrink-0 font-semibold",
                        item.qty <= 0
                          ? "text-retail-destructive"
                          : "text-retail-status-pending",
                      )}
                    >
                      {item.qty} left
                    </span>
                  </li>
                ))}
              </ul>
            </DashboardPanel>
          )}
        </div>
      </div>
    </div>
  );
}
