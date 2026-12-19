import type { Metadata } from "next";
import Link from "next/link";
import { PlusIcon, SearchIcon } from "lucide-react";

import { EmptyState } from "@/retail/components/shared/EmptyState";
import { PageHeader } from "@/retail/components/shared/PageHeader";
import { buttonVariants } from "@/retail/components/ui/button";
import { Input } from "@/retail/components/ui/input";
import {
  OrderRows,
  type OrderFollowUp,
} from "@/retail/features/orders/components/OrderRows";
import { followUpSchedule } from "@/retail/features/orders/followUp";
import { getFollowUpDates, listOrders } from "@/retail/features/orders/queries";
import { followUpMessage } from "@/retail/features/orders/whatsapp";
import { getSettings } from "@/retail/features/settings/queries";
import { todayIn, whatsappLink } from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

import type { OrderStatus } from "@/retail/types/domain";

export const metadata: Metadata = { title: "Orders" };

type Filter = OrderStatus | "open" | "due" | "all";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "due", label: "Due / late" },
  { value: "pending", label: "Booked" },
  { value: "at_lab", label: "At lab" },
  { value: "ready", label: "Ready" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function OrdersPage({
  searchParams,
}: PageProps<"/retail/orders">) {
  const params = await searchParams;
  const q = one(params.q).slice(0, 60);
  const statusParam = one(params.status);
  const filter: Filter = FILTERS.some((f) => f.value === statusParam)
    ? (statusParam as Filter)
    : "all";
  const page = Math.max(
    1,
    Math.min(1000, Number.parseInt(one(params.page), 10) || 1),
  );

  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const { rows, hasMore } = await listOrders({
    status: filter === "all" ? undefined : filter,
    query: q,
    page,
    today,
  });

  // Delivered orders get a follow-up cell: due ones show a WhatsApp button
  // straight from the list, the rest show when the next one falls due.
  const followUpDates = await getFollowUpDates(
    rows.filter((r) => r.status === "delivered").map((r) => r.id),
  );
  const followUps = new Map<string, OrderFollowUp>();
  for (const row of rows) {
    const dates = followUpDates.get(row.id);
    if (row.status !== "delivered" || !dates?.delivered_at) continue;
    followUps.set(row.id, {
      schedule: followUpSchedule(dates.delivered_at, dates.follow_up_sent_at),
      whatsappLink: whatsappLink(
        row.customer_phone,
        settings.country_code,
        followUpMessage({
          shopName: settings.shop_name,
          shopPhone: settings.phone,
          currency: settings.currency,
          customerName: row.customer_name,
          orderNo: row.order_no,
        }),
      ),
    });
  }

  const href = (next: { status?: Filter; page?: number }) => {
    const sp = new URLSearchParams();
    const status = next.status ?? filter;
    if (status !== "all") sp.set("status", status);
    if (q) sp.set("q", q);
    if (next.page && next.page > 1) sp.set("page", String(next.page));
    const s = sp.toString();
    return s ? `/retail/orders?${s}` : "/retail/orders";
  };

  return (
    <>
      <PageHeader
        title="Orders"
        description="Search by customer name, phone or order number."
        actions={
          <Link
            href="/retail/orders/new"
            className={cn(buttonVariants({ size: "lg" }), "rounded-retail-xl")}
          >
            <PlusIcon /> New order
          </Link>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <form action="/retail/orders" className="relative lg:w-80">
          {filter !== "all" && (
            <input type="hidden" name="status" value={filter} />
          )}
          <SearchIcon className="text-retail-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Name, phone or #"
            aria-label="Search orders"
            className="pl-9"
          />
        </form>
        <nav
          aria-label="Filter by status"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0 lg:pb-0"
        >
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={href({ status: f.value })}
              aria-current={f.value === filter ? "page" : undefined}
              className={cn(
                "h-9 shrink-0 content-center rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                f.value === filter
                  ? "bg-retail-foreground text-retail-background border-transparent"
                  : "bg-retail-card text-retail-muted-foreground hover:text-retail-foreground",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </div>

      <section className="card-surface overflow-hidden">
        {rows.length ? (
          <OrderRows
            rows={rows}
            currency={settings.currency}
            today={today}
            followUps={followUps}
            showDue={
              filter === "open" ||
              filter === "due" ||
              filter === "ready" ||
              filter === "at_lab" ||
              filter === "pending"
            }
          />
        ) : (
          <EmptyState
            title={q ? `No orders match “${q}”` : "No orders here yet"}
          >
            {q
              ? "Try the phone number or order number instead."
              : "New orders show up here as soon as they are saved."}
          </EmptyState>
        )}
      </section>

      {(page > 1 || hasMore) && (
        <nav
          aria-label="Pages"
          className="mt-4 flex items-center justify-between"
        >
          {page > 1 ? (
            <Link
              href={href({ page: page - 1 })}
              className={buttonVariants({ variant: "outline" })}
            >
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-retail-muted-foreground text-sm">
            Page {page}
          </span>
          {hasMore ? (
            <Link
              href={href({ page: page + 1 })}
              className={buttonVariants({ variant: "outline" })}
            >
              Older
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}