import type { ReactNode } from "react";

import { OptiSourceMark } from "@/retail/components/shared/OptiSourceMark";
import { offlineHref } from "@/retail/features/offline/offlineRoutes";
import { formatInstant } from "@/retail/lib/format";

import type { OfflineShop } from "@/retail/features/offline/types";

const NAV = [
  { href: "", label: "Today" },
  { href: "/orders", label: "Orders" },
  { href: "/stock", label: "Stock" },
  { href: "/customers", label: "Customers" },
  { href: "/expenses", label: "Expenses" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
] as const;

interface OfflineFrameProps {
  shop: OfflineShop;
  /** True when the data was just fetched; false when it came from this device. */
  live: boolean;
  children: ReactNode;
}

/** Header, status line and navigation shared by every offline view. */
export function OfflineFrame({ shop, live, children }: OfflineFrameProps) {
  const { settings, savedAt, truncated } = shop.snapshot;
  const anyTruncated =
    truncated.orders || truncated.customers || truncated.items;

  return (
    <div className="min-h-dvh">
      <header className="bg-retail-card/90 border-b backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <OptiSourceMark className="h-7 w-12" />
            <div>
              <p className="font-retail-heading text-base font-bold">
                {settings.shop_name}
              </p>
              <p className="text-retail-muted-foreground text-xs">
                Offline copy
              </p>
            </div>
          </div>
          <nav aria-label="Offline sections" className="flex flex-wrap gap-1">
            {NAV.map((item) => (
              <a
                key={item.label}
                href={offlineHref(item.href)}
                className="text-retail-muted-foreground hover:bg-retail-muted hover:text-retail-foreground rounded-retail-lg px-3 py-1.5 text-sm font-medium transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <p
          role="status"
          className={
            live
              ? "rounded-retail-xl border border-emerald-600/20 bg-emerald-600/8 px-4 py-2.5 text-sm text-emerald-800"
              : "rounded-retail-xl border border-amber-500/30 bg-amber-400/12 px-4 py-2.5 text-sm text-amber-900"
          }
        >
          {live
            ? "Live data, just updated."
            : `Offline copy saved ${formatInstant(savedAt, settings.timezone)}. You can view it, but changes need a connection.`}
          {anyTruncated && " This device keeps the most recent records only."}
        </p>
        {children}
      </main>
    </div>
  );
}
