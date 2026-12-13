import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRightIcon,
  BoxesIcon,
  HeartHandshakeIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";

import { CountUp } from "@/retail/components/shared/CountUp";
import { EmptyState } from "@/retail/components/shared/EmptyState";
import { ITEM_CATEGORIES } from "@/retail/constants/app";
import { getLowStock } from "@/retail/features/inventory/queries";
import { FollowUpActions } from "@/retail/features/orders/components/FollowUpActions";
import { OrderRows } from "@/retail/features/orders/components/OrderRows";
import {
  getOutstandingBalance,
  listFollowUpsDue,
  listOrders,
} from "@/retail/features/orders/queries";
import { followUpMessage } from "@/retail/features/orders/whatsapp";
import { MonthChart } from "@/retail/features/reports/components/MonthChart";
import { getDailyTotals, sumTotals } from "@/retail/features/reports/queries";
import { getSettings } from "@/retail/features/settings/queries";
import {
  formatInstant,
  formatMoney,
  monthRange,
  todayIn,
  whatsappLink,
} from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

export const metadata: Metadata = { title: "Today" };

const OPEN_ON_DASHBOARD = 8;
const FOLLOW_UPS_ON_DASHBOARD = 8;

interface QuickAction {
  href: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  primary?: boolean;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    href: "/retail/orders/new",
    label: "New order",
    hint: "Book frames or lenses",
    icon: PlusIcon,
    primary: true,
  },
  {
    href: "/retail/orders",
    label: "Find an order",
    hint: "By name, phone or number",
    icon: SearchIcon,
  },
  {
    href: "/retail/expenses",
    label: "Add expense",
    hint: "Log what you spent",
    icon: ReceiptIcon,
  },
  {
    href: "/retail/inventory?low=1",
    label: "Restock",
    hint: "See what's running low",
    icon: BoxesIcon,
  },
];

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
  const net = mtd.collected - mtd.expenses;
  const money = (n: number) => formatMoney(n, settings.currency);
  const cur = `${settings.currency} `;
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: settings.timezone,
  }).format(new Date());

  const ledger = [
    {
      label: "Sales today",
      value: todayTotals.sales,
      note: `${todayTotals.orders} order${todayTotals.orders === 1 ? "" : "s"} booked`,
    },
    {
      label: "Cash in today",
      value: todayTotals.collected,
      note: "Advances and balances received",
    },
    {
      label: "Spent today",
      value: todayTotals.expenses,
      note: "Shop expenses",
      href: "/retail/expenses",
    },
    {
      label: "Customers owe",
      value: outstanding.amount,
      note: `${outstanding.orders} order${outstanding.orders === 1 ? "" : "s"} with a balance`,
      href: "/retail/orders?status=open",
    },
  ];

  return (
    <div className="stagger space-y-6">
      <div>
        <span aria-hidden className="accent-bar mb-3" />
        <p className="text-retail-muted-foreground mb-1 text-sm font-medium">
          OptiSource PK · Retail dashboard · {dateLabel}
        </p>
        <h1 className="text-3xl font-bold sm:text-[2.1rem]">
          {greeting(settings.timezone)}
        </h1>
      </div>

      <nav
        aria-label="Quick actions"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {QUICK_ACTIONS.map(({ href, label, hint, icon: Icon, primary }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "lift press group rounded-retail-2xl flex items-center gap-3 p-4 sm:p-5",
              primary
                ? "glint bg-retail-primary text-retail-primary-foreground border-transparent"
                : "card-surface hover:border-retail-foreground/15",
            )}
          >
            <span
              className={cn(
                "rounded-retail-xl grid size-10 shrink-0 place-items-center",
                primary
                  ? "bg-white/15"
                  : "bg-retail-muted text-retail-coat-violet",
              )}
            >
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.95rem] font-semibold">
                {label}
              </span>
              <span
                className={cn(
                  "hidden truncate text-xs sm:block",
                  primary ? "text-white/70" : "text-retail-muted-foreground",
                )}
              >
                {hint}
              </span>
            </span>
            <ArrowRightIcon className="size-4 shrink-0 opacity-60 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
          </Link>
        ))}
      </nav>

      <section
        aria-label="Today's figures"
        className="card-surface grid grid-cols-2 lg:grid-cols-4"
      >
        {ledger.map((item, i) => {
          const body = (
            <>
              <p className="text-retail-muted-foreground text-sm font-medium">
                {item.label}
              </p>
              <p className="font-retail-heading mt-2 text-2xl font-bold sm:text-3xl">
                <CountUp value={item.value} prefix={cur} />
              </p>
              <p className="text-retail-muted-foreground mt-1 text-xs">
                {item.note}
              </p>
            </>
          );
          const cls = cn(
            "block p-5 sm:p-6",
            i % 2 === 1 && "border-l",
            i >= 2 && "border-t lg:border-t-0",
            i === 2 && "lg:border-l",
            item.href && "transition-colors hover:bg-retail-muted/50",
          );
          return item.href ? (
            <Link key={item.label} href={item.href} className={cls}>
              {body}
            </Link>
          ) : (
            <div key={item.label} className={cls}>
              {body}
            </div>
          );
        })}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="open-heading"
          className="card-surface overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 pt-5 pb-3 sm:px-6">
            <div>
              <h2 id="open-heading" className="text-lg font-semibold">
                Waiting to go out
              </h2>
              <p className="text-retail-muted-foreground text-sm">
                Open orders, soonest delivery first
              </p>
            </div>
            <Link
              href="/retail/orders?status=open"
              className="text-retail-muted-foreground hover:text-retail-foreground inline-flex items-center gap-1 text-sm font-medium"
            >
              All <ArrowRightIcon className="size-4" />
            </Link>
          </div>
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
        </section>

        <div className="space-y-5">
          {followUps.length > 0 && (
            <section
              aria-labelledby="follow-ups-heading"
              className="card-surface p-5 sm:p-6"
            >
              <div className="mb-3">
                <h2
                  id="follow-ups-heading"
                  className="flex items-center gap-2 text-lg font-semibold"
                >
                  <HeartHandshakeIcon className="text-retail-success size-4" />{" "}
                  Follow-ups due
                  <span className="text-retail-muted-foreground text-sm font-normal">
                    ({followUps.length})
                  </span>
                </h2>
                <p className="text-retail-muted-foreground text-sm">
                  Ask delivered customers if their new glasses are comfortable
                </p>
              </div>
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
            </section>
          )}

          <section
            aria-labelledby="month-heading"
            className="card-surface p-5 sm:p-6"
          >
            <div className="mb-5 flex items-baseline justify-between gap-2">
              <h2 id="month-heading" className="text-lg font-semibold">
                This month
              </h2>
              <Link
                href="/retail/reports"
                className="text-retail-muted-foreground hover:text-retail-foreground text-sm font-medium"
              >
                Reports
              </Link>
            </div>
            <dl className="mb-6 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-retail-muted-foreground">Sales</dt>
                <dd className="font-retail-heading text-lg font-bold">
                  {money(mtd.sales)}
                </dd>
              </div>
              <div>
                <dt className="text-retail-muted-foreground">Expenses</dt>
                <dd className="font-retail-heading text-lg font-bold">
                  {money(mtd.expenses)}
                </dd>
              </div>
              <div>
                <dt className="text-retail-muted-foreground">Net cash</dt>
                <dd
                  className={cn(
                    "font-retail-heading text-lg font-bold",
                    net < 0 && "text-retail-destructive",
                  )}
                >
                  {money(net)}
                </dd>
              </div>
            </dl>
            <MonthChart
              days={month}
              start={start}
              end={end}
              today={today}
              currency={settings.currency}
            />
          </section>

          {lowStock.length > 0 && (
            <section
              aria-labelledby="low-heading"
              className="card-surface p-5 sm:p-6"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2
                  id="low-heading"
                  className="flex items-center gap-2 text-lg font-semibold"
                >
                  <TriangleAlertIcon className="text-retail-status-pending size-4" />{" "}
                  Running low
                </h2>
                <Link
                  href="/retail/inventory?low=1"
                  className="text-retail-muted-foreground hover:text-retail-foreground text-sm font-medium"
                >
                  Restock
                </Link>
              </div>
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
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
