"use client";

import { useEffect } from "react";

import { flushOutbox } from "@/retail/features/offline/outbox";
import { refreshOfflineShell } from "@/retail/features/offline/shellCache";
import { syncShopSnapshot } from "@/retail/features/offline/syncSnapshot";
import { logger } from "@/retail/lib/logger";
import { clearSavedSnapshot } from "@/retail/lib/offline/vault";

const SERVICE_WORKER_URL = "/retail-sw.js";
const SERVICE_WORKER_SCOPE = "/retail/";
const SYNC_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Keeps the device in step with the shop while the retail app is open: registers
 * the service worker, sends queued changes, then saves the shop's data and the
 * viewer's files whenever the device is online. Renders nothing; failures are
 * logged, never shown.
 */
export function OfflineSync() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const refresh = async (): Promise<void> => {
      if (!navigator.onLine) return;
      try {
        // Send first, so the copy saved below already includes this device's changes.
        await flushOutbox();
        await refreshOfflineShell();
        const result = await syncShopSnapshot();
        // An expired session keeps unsent changes. Only a person signing out removes them.
        if (result.status === "signed-out") await clearSavedSnapshot();
      } catch (cause) {
        logger.warn("Offline copy not refreshed", {
          reason: cause instanceof Error ? cause.name : "unknown",
        });
      }
    };

    navigator.serviceWorker
      .register(SERVICE_WORKER_URL, { scope: SERVICE_WORKER_SCOPE })
      .then(refresh)
      .catch((error: unknown) => {
        logger.warn("Retail service worker not registered", {
          reason: error instanceof Error ? error.message : "unknown",
        });
      });

    const onOnline = () => void refresh();
    const timer = window.setInterval(onOnline, SYNC_INTERVAL_MS);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return null;
}
