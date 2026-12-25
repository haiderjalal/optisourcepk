"use client";

import { useState } from "react";
import { MinusIcon, PlusIcon } from "lucide-react";

import { Button } from "@/retail/components/ui/button";
import {
  newOperationEnvelope,
  queueChange,
} from "@/retail/features/offline/outbox";

/** Queues a one-piece stock change for this item. The count changes on the shop once it is sent. */
export function OfflineStockStepper({
  itemId,
  label,
}: {
  itemId: string;
  label: string;
}) {
  const [message, setMessage] = useState<string | null>(null);

  const change = async (delta: 1 | -1) => {
    const result = await queueChange({
      ...newOperationEnvelope(),
      kind: "adjust_stock",
      itemId,
      delta,
    });
    setMessage(result.ok ? "Saved on this device" : result.message);
  };

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Take one out of ${label}`}
          onClick={() => void change(-1)}
        >
          <MinusIcon />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Add one to ${label}`}
          onClick={() => void change(1)}
        >
          <PlusIcon />
        </Button>
      </div>
      {message && (
        <span role="status" className="text-retail-muted-foreground text-xs">
          {message}
        </span>
      )}
    </div>
  );
}
