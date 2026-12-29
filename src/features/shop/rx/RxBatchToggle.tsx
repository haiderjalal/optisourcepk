import { toggleRxBatchAction } from "./batch-actions";

/**
 * Save an RX order to the shop's batch, or take it out. A plain form posting
 * to a server action, so it works without client JavaScript.
 */
export function RxBatchToggle({
  orderId,
  position,
}: {
  orderId: string;
  /** The order's place in the batch (1, 2, 3…), or null when it is not saved. */
  position: number | null;
}) {
  const saved = position !== null;
  return (
    <form action={toggleRxBatchAction}>
      <input type="hidden" name="orderId" value={orderId} />
      {saved && <input type="hidden" name="remove" value="true" />}
      <button
        type="submit"
        aria-pressed={saved}
        className={
          saved
            ? "border-accent-600 bg-accent-50 text-accent-700 inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium"
            : "text-navy-700 border-mist-300 hover:bg-mist-100 inline-flex h-8 items-center rounded-lg border bg-white px-2.5 text-xs font-medium transition-colors"
        }
      >
        {saved ? `In batch #${position} · remove` : "Save to batch"}
      </button>
    </form>
  );
}
