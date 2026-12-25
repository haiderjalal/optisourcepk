"use client";

import { Button } from "@/components/ui/button";

import { useInquiryOutbox } from "./useInquiryOutbox";

/**
 * Says which inquiries are waiting on this device, and lets the visitor send
 * them now or discard one. Renders nothing when there are none.
 */
export function PendingInquiriesNotice() {
  const { entries, sending, sendNow, discard } = useInquiryOutbox();

  if (entries.length === 0) return null;

  const onDiscard = async (requestId: string) => {
    if (!window.confirm("Discard this saved inquiry? It will not be sent."))
      return;
    await discard(requestId);
  };

  return (
    <section
      aria-labelledby="pending-inquiries-title"
      className="rounded-card mb-6 space-y-3 border border-amber-200 bg-amber-50/70 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="pending-inquiries-title"
          className="text-sm font-semibold text-amber-900"
        >
          {entries.length === 1
            ? "1 inquiry is saved on this device"
            : `${entries.length} inquiries are saved on this device`}
        </h2>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void sendNow()}
          disabled={sending}
        >
          {sending ? "Sending…" : "Send now"}
        </Button>
      </div>
      <p className="text-sm text-amber-900/80">
        They will be sent automatically when you are online. Nothing is sent to
        us until then.
      </p>
      <ul className="divide-y divide-amber-200">
        {entries.map((entry) => (
          <li
            key={entry.requestId}
            className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
          >
            <span className="min-w-0">
              <span className="block font-medium text-amber-950">
                {entry.body.form.businessName || "Trade inquiry"}, saved{" "}
                {formatSaved(entry.createdAt)}
              </span>
              {entry.status === "rejected" && (
                <span className="block text-xs text-red-800">
                  {entry.message}
                </span>
              )}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void onDiscard(entry.requestId)}
            >
              Discard
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatSaved(iso: string): string {
  return new Date(iso).toLocaleString("en-PK", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
