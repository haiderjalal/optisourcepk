import { OFFLINE_SHELL_PATH } from "@/retail/features/offline/syncSnapshot";

const STATIC_ASSET_PATTERN = /\/_next\/static\/[^"'\s<>\\)]+/g;

/** Build-specific script and style paths referenced by a page's HTML. */
export function extractStaticAssetPaths(html: string): string[] {
  return [...new Set(html.match(STATIC_ASSET_PATTERN) ?? [])];
}

/**
 * Asks the service worker to store the offline viewer's files (the page and
 * its scripts and styles) for the current build. Files from older builds are
 * dropped. Needs a connection; the saved copy of the shop data is untouched.
 */
export async function refreshOfflineShell(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;

  const response = await fetch(OFFLINE_SHELL_PATH, { cache: "no-store" });
  if (!response.ok) return;
  const urls = [
    OFFLINE_SHELL_PATH,
    ...extractStaticAssetPaths(await response.text()),
  ];

  const registration = await navigator.serviceWorker.ready;
  registration.active?.postMessage({ type: "cache-shell", urls });
}
