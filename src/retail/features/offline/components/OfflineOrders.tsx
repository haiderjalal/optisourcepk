import { useState } from "react";

import { EmptyState } from "@/retail/components/shared/EmptyState";
import { Input } from "@/retail/components/ui/input";
import { cn } from "@/retail/lib/utils";
import { OfflineOrderRow } from "@/retail/features/offline/components/OfflineOrderRow";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { filterOrders } from "@/retail/features/offline/snapshotViews";

import type { OrderFilter } from "@/retail/features/offline/snapshotViews";
import type { OfflineShop } from "@/retail/features/offline/types";

const FILTERS: { value: OrderFilter; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "due", label: "Due" },
  { value: "pending", label: "Booked" },
  { value: "at_lab", label: "At lab" },
  { value: "ready", label: "Ready" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All" },
];

export function OfflineOrders({ shop }: { shop: OfflineShop }) {
  const { snapshot, today } = shop;
  const [filter, setFilter] = useState<OrderFilter>("open");
  const [query, setQuery] = useState("");
  const rows = filterOrders(snapshot.orders, { filter, query, today });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-retail-heading text-3xl font-bold">Orders</h1>
        <p className="text-retail-muted-foreground mt-1 text-sm">
          Orders saved on this device, newest first within each status.
        </p>
      </div>

      <a
        href={offlineHref("/orders/new")}
        className="bg-retail-foreground text-retail-background rounded-retail-lg inline-flex h-10 items-center self-start px-4 text-sm font-medium"
      >
        New order
      </a>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div
          role="group"
          aria-label="Filter orders"
          className="flex flex-wrap gap-2"
        >
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "rounded-retail-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                filter === f.value
                  ? "border-retail-primary bg-retail-primary text-retail-primary-foreground"
                  : "border-retail-input bg-retail-card text-retail-muted-foreground hover:text-retail-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="w-full sm:w-72">
          <label htmlFor="offline-order-search" className="sr-only">
            Search by customer, phone or order number
          </label>
          <Input
            id="offline-order-search"
            type="search"
            placeholder="Customer, phone or order no."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="No orders match">
            Try another status or search.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {rows.map((o) => (
              <OfflineOrderRow
                key={o.id}
                order={o}
                currency={snapshot.settings.currency}
                today={today}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
