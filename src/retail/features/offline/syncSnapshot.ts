import {
  clearShopVault,
  loadShopSnapshot,
  saveShopSnapshot,
} from "@/retail/lib/offline/vault";
import { logger } from "@/retail/lib/logger";

import type { ShopSnapshot } from "@/retail/features/offline/types";

export const SNAPSHOT_ENDPOINT = "/retail/snapshot";
export const OFFLINE_SHELL_PATH = "/retail/offline";

export type SyncResult =
  | { status: "saved"; snapshot: ShopSnapshot }
  | { status: "signed-out" }
  | { status: "unavailable" };

interface SnapshotResponse {
  success: boolean;
  data?: ShopSnapshot;
}

/** Downloads the signed-in shop's data and stores it encrypted on this device. */
export async function syncShopSnapshot(): Promise<SyncResult> {
  let response: Response;
  try {
    response = await fetch(SNAPSHOT_ENDPOINT, {
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    return { status: "unavailable" };
  }
  if (response.status === 401) return { status: "signed-out" };
  if (!response.ok) return { status: "unavailable" };

  const body = (await response
    .json()
    .catch(() => null)) as SnapshotResponse | null;
  if (!body?.success || !body.data) return { status: "unavailable" };

  try {
    await saveShopSnapshot(body.data);
  } catch (cause) {
    logger.error("Offline copy could not be stored", {
      reason: cause instanceof Error ? cause.name : "unknown",
    });
    return { status: "unavailable" };
  }
  return { status: "saved", snapshot: body.data };
}

/**
 * The offline viewer's data: fresh from the server when online, otherwise the
 * saved copy. A session that has ended clears the saved copy.
 */
export async function loadShopData(): Promise<
  | { kind: "ready"; snapshot: ShopSnapshot; live: boolean }
  | { kind: "signed-out" }
  | { kind: "empty" }
  | { kind: "error" }
> {
  if (navigator.onLine) {
    const result = await syncShopSnapshot();
    if (result.status === "signed-out") {
      await clearShopVault();
      return { kind: "signed-out" };
    }
    if (result.status === "saved")
      return { kind: "ready", snapshot: result.snapshot, live: true };
  }

  try {
    const saved = await loadShopSnapshot();
    return saved
      ? { kind: "ready", snapshot: saved, live: false }
      : { kind: "empty" };
  } catch {
    return { kind: "error" };
  }
}
