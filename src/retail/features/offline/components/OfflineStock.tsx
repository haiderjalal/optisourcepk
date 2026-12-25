import { useState } from "react";

import { EmptyState } from "@/retail/components/shared/EmptyState";
import { Input } from "@/retail/components/ui/input";
import { ITEM_CATEGORIES } from "@/retail/constants/app";
import {
  filterItems,
  isLowStock,
  stockSummary,
} from "@/retail/features/offline/snapshotViews";
import { OfflineStockStepper } from "@/retail/features/offline/components/OfflineStockStepper";
import { formatMoney } from "@/retail/lib/format";
import { cn } from "@/retail/lib/utils";

import type { OfflineShop } from "@/retail/features/offline/types";
import type { ItemCategory } from "@/retail/types/domain";

export function OfflineStock({ shop }: { shop: OfflineShop }) {
  const { settings, items } = shop.snapshot;
  const [category, setCategory] = useState<ItemCategory | "">("");
  const [query, setQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  const rows = filterItems(items, {
    category: category || undefined,
    query,
    lowOnly,
  });
  const summary = stockSummary(items);
  const money = (n: number) => formatMoney(n, settings.currency);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-retail-heading text-3xl font-bold">Stock</h1>
        <p className="text-retail-muted-foreground mt-1 text-sm">
          Stock levels as of the last saved copy.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Tile label="Pieces" value={String(summary.pieces)} />
        <Tile label="Cost value" value={money(summary.costValue)} />
        <Tile label="Sale value" value={money(summary.saleValue)} />
        <Tile
          label="Low stock"
          value={String(summary.low)}
          tone={summary.low > 0 ? "attention" : undefined}
        />
      </dl>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full sm:w-72">
          <label htmlFor="offline-stock-search" className="sr-only">
            Search stock by name, brand or details
          </label>
          <Input
            id="offline-stock-search"
            type="search"
            placeholder="Name, brand or details"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label htmlFor="offline-stock-category" className="sr-only">
          Category
        </label>
        <select
          id="offline-stock-category"
          value={category}
          onChange={(e) => setCategory(e.target.value as ItemCategory | "")}
          className="border-retail-input bg-retail-card rounded-retail-lg h-10 border px-3 text-sm"
        >
          <option value="">All categories</option>
          {(Object.keys(ITEM_CATEGORIES) as ItemCategory[]).map((c) => (
            <option key={c} value={c}>
              {ITEM_CATEGORIES[c]}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={lowOnly}
          onClick={() => setLowOnly((v) => !v)}
          className={cn(
            "rounded-retail-lg h-10 border px-3 text-sm font-medium",
            lowOnly
              ? "border-amber-500 bg-amber-400/20 text-amber-900"
              : "border-retail-input bg-retail-card text-retail-muted-foreground",
          )}
        >
          Low stock only
        </button>
      </div>

      <div className="card-surface overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState title="No stock matches">
            Try another category or search.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {rows.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {item.brand ? `${item.brand} ` : ""}
                    {item.name}
                  </span>
                  <span className="text-retail-muted-foreground block truncate text-xs">
                    {ITEM_CATEGORIES[item.category]}
                    {item.details ? ` · ${item.details}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span
                    className={cn(
                      "font-retail-mono block font-semibold",
                      isLowStock(item) && "text-amber-700",
                    )}
                  >
                    {item.qty} in stock
                  </span>
                  <span className="font-retail-mono text-retail-muted-foreground block text-xs">
                    {money(item.price)}
                  </span>
                </span>
                <OfflineStockStepper itemId={item.id} label={item.name} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Tile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "attention";
}) {
  return (
    <div className="card-surface p-4">
      <dt className="text-retail-muted-foreground text-xs font-medium">
        {label}
      </dt>
      <dd
        className={cn(
          "font-retail-mono mt-1 text-lg font-semibold",
          tone === "attention" && "text-amber-700",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
