import { useState } from "react";

import { EmptyState } from "@/retail/components/shared/EmptyState";
import { Input } from "@/retail/components/ui/input";
import {
  customerBalance,
  customerOrders,
  filterCustomers,
} from "@/retail/features/offline/snapshotViews";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { formatMoney } from "@/retail/lib/format";

import type { OfflineShop } from "@/retail/features/offline/types";

export function OfflineCustomers({ shop }: { shop: OfflineShop }) {
  const { settings, customers, orders } = shop.snapshot;
  const [query, setQuery] = useState("");
  const rows = filterCustomers(customers, query);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-retail-heading text-3xl font-bold">Customers</h1>
        <p className="text-retail-muted-foreground mt-1 text-sm">
          Search by name or phone number.
        </p>
      </div>

      <div className="w-full sm:w-80">
        <label htmlFor="offline-customer-search" className="sr-only">
          Search customers by name or phone
        </label>
        <Input
          id="offline-customer-search"
          type="search"
          placeholder="Name or phone"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="card-surface overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="No customers match">
            Try another name or number.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {rows.map((c) => {
              const balance = customerBalance(orders, c.id);
              const count = customerOrders(orders, c.id).length;
              return (
                <li key={c.id}>
                  <a
                    href={offlineHref(`/customers/${c.id}`)}
                    className="hover:bg-retail-muted/60 flex items-center justify-between gap-4 px-5 py-3 text-sm transition-colors"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {c.name}
                      </span>
                      <span className="font-retail-mono text-retail-muted-foreground block text-xs">
                        {c.phone}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs">
                      <span className="text-retail-muted-foreground block">
                        {count} order{count === 1 ? "" : "s"}
                      </span>
                      {balance > 0 && (
                        <span className="font-retail-mono block font-semibold text-amber-700">
                          Owes {formatMoney(balance, settings.currency)}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
