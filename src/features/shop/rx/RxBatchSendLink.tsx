"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { whatsappLink } from "./whatsapp";

/**
 * The batch's WhatsApp link, with the same optician tick as a single order.
 * Both messages are built on the server; this only chooses which one the link
 * opens, so no order data is needed in the browser.
 */
export function RxBatchSendLink({
  count,
  message,
  messageWithOptician,
}: {
  count: number;
  message: string;
  /** Null when no order in the batch has an optician to include. */
  messageWithOptician: string | null;
}) {
  const [includeOptician, setIncludeOptician] = useState(false);
  const noun = count === 1 ? "order" : "orders";

  return (
    <div className="flex flex-wrap items-center gap-3">
      {messageWithOptician && (
        <label className="text-navy-600 inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeOptician}
            onChange={(e) => setIncludeOptician(e.target.checked)}
            className="size-4"
          />
          Include optician names
        </label>
      )}
      <a
        href={whatsappLink(
          includeOptician && messageWithOptician ? messageWithOptician : message,
        )}
        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
      >
        <MessageCircle className="size-4" aria-hidden />
        Send {count} {noun} on WhatsApp
      </a>
    </div>
  );
}
