"use client";

import { useOptimistic, useTransition } from "react";
import { MinusIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";

import { adjustStock } from "@/retail/features/inventory/actions";
import { cn } from "@/retail/lib/utils";

/** Tap +/− to count stock; the number moves instantly and the server catches up. */
export function QtyStepper({ itemId, qty, lowStock, label }: { itemId: string; qty: number; lowStock: number; label: string }) {
  const [shown, addOptimistic] = useOptimistic(qty, (current: number, delta: number) => current + delta);
  const [, start] = useTransition();

  const change = (delta: number) =>
    start(async () => {
      addOptimistic(delta);
      const result = await adjustStock(itemId, delta);
      if (!result.ok) toast.error(result.message);
    });

  const tone = shown < 0 ? "text-retail-destructive" : shown <= lowStock ? "text-retail-status-pending" : "text-retail-foreground";

  return (
    <div className="inline-flex items-center rounded-retail-xl border bg-retail-card">
      <button
        type="button"
        aria-label={`One less ${label}`}
        onClick={() => change(-1)}
        className="grid size-9 place-items-center rounded-l-retail-xl text-retail-muted-foreground transition-colors hover:bg-retail-muted active:scale-90"
      >
        <MinusIcon className="size-4" />
      </button>
      <output aria-live="polite" aria-label={`${label} in stock`} className={cn("w-10 text-center font-retail-mono text-sm font-semibold", tone)}>
        {shown}
      </output>
      <button
        type="button"
        aria-label={`One more ${label}`}
        onClick={() => change(1)}
        className="grid size-9 place-items-center rounded-r-retail-xl text-retail-muted-foreground transition-colors hover:bg-retail-muted active:scale-90"
      >
        <PlusIcon className="size-4" />
      </button>
    </div>
  );
}
