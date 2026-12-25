// Maps a /retail/offline/... address to the view to show. Pure, so it is tested directly.

export const OFFLINE_BASE = "/retail/offline";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OfflineRoute =
  | { name: "dashboard" }
  | { name: "orders" }
  | { name: "order"; id: string }
  | { name: "new-order" }
  | { name: "stock" }
  | { name: "customers" }
  | { name: "customer"; id: string }
  | { name: "expenses" }
  | { name: "reports" }
  | { name: "settings" }
  | { name: "unknown" };

export function resolveOfflineRoute(pathname: string): OfflineRoute {
  const rest = pathname.startsWith(OFFLINE_BASE)
    ? pathname.slice(OFFLINE_BASE.length)
    : pathname;
  const [first, second, extra] = rest.split("/").filter(Boolean);
  if (extra !== undefined) return { name: "unknown" };

  if (!first) return { name: "dashboard" };
  if (first === "orders") {
    if (!second) return { name: "orders" };
    if (second === "new") return { name: "new-order" };
    return UUID_PATTERN.test(second)
      ? { name: "order", id: second }
      : { name: "unknown" };
  }
  if (first === "customers") {
    if (!second) return { name: "customers" };
    return UUID_PATTERN.test(second)
      ? { name: "customer", id: second }
      : { name: "unknown" };
  }
  if (second) return { name: "unknown" };
  if (first === "stock") return { name: "stock" };
  if (first === "expenses") return { name: "expenses" };
  if (first === "reports") return { name: "reports" };
  if (first === "settings") return { name: "settings" };
  return { name: "unknown" };
}

/** Links within the offline viewer. Full page loads, so the service worker serves them. */
export function offlineHref(path: string): string {
  return `${OFFLINE_BASE}${path}`;
}
