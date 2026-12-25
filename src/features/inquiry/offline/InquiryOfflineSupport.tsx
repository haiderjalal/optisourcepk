"use client";

import { useEffect } from "react";

import { logger } from "@/lib/logger";

const WORKER_URL = "/inquiry-sw.js";
const WORKER_SCOPE = "/inquiry";

/**
 * Registers the inquiry page's service worker so the form opens without a
 * connection. Renders nothing; a failure is logged and the form still works online.
 */
export function InquiryOfflineSupport() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register(WORKER_URL, { scope: WORKER_SCOPE })
      .catch((error: unknown) => {
        logger.warn("Inquiry service worker not registered", {
          reason: error instanceof Error ? error.message : "unknown",
        });
      });
  }, []);

  return null;
}
