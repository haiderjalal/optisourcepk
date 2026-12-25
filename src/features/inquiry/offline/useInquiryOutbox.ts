"use client";

import { useCallback, useEffect, useState } from "react";

import {
  INQUIRY_OUTBOX_EVENT,
  discardQueuedInquiry,
  listQueuedInquiries,
  sendQueuedInquiries,
} from "@/features/inquiry/offline/inquiryOutbox";

import type { QueuedInquiry } from "@/features/inquiry/offline/inquiryStore";

/**
 * Inquiries saved on this device. Sends them when the page opens and whenever
 * the connection returns. Re-reads the list after every change.
 */
export function useInquiryOutbox() {
  const [entries, setEntries] = useState<QueuedInquiry[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    const reload = () => {
      void listQueuedInquiries()
        .then((next) => {
          if (active) setEntries(next);
        })
        .catch(() => {
          // IndexedDB can be unavailable (private browsing). Nothing is saved, so nothing is listed.
        });
    };
    const sendAndReload = () => {
      void sendQueuedInquiries().finally(reload);
    };

    reload();
    sendAndReload();
    window.addEventListener(INQUIRY_OUTBOX_EVENT, reload);
    window.addEventListener("online", sendAndReload);
    return () => {
      active = false;
      window.removeEventListener(INQUIRY_OUTBOX_EVENT, reload);
      window.removeEventListener("online", sendAndReload);
    };
  }, []);

  const sendNow = useCallback(async () => {
    setSending(true);
    await sendQueuedInquiries();
    setEntries(await listQueuedInquiries().catch(() => []));
    setSending(false);
  }, []);

  const discard = useCallback(async (requestId: string) => {
    await discardQueuedInquiry(requestId);
    setEntries(await listQueuedInquiries().catch(() => []));
  }, []);

  return { entries, sending, sendNow, discard };
}
