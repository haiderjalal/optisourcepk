import { formatRxNo } from "@/lib/format";
import type { RxBatchJob } from "@/services/shop/rx-batch.service";
import { clearRxBatchAction } from "./batch-actions";
import { RxBatchSendLink } from "./RxBatchSendLink";
import { rxBatchMessage, rxMessageOrderFrom } from "./whatsapp";

/**
 * The saved RX batch: which orders are in it, the combined WhatsApp message to
 * the lab, and a way to empty it once sent. Nothing is sent from here; WhatsApp
 * opens with the message typed and the operator chooses the contact.
 */
export function RxBatchPanel({ jobs }: { jobs: RxBatchJob[] }) {
  if (jobs.length === 0) return null;

  const batch = jobs.map((job) => ({
    order: rxMessageOrderFrom(job.order, job.shopName),
    lines: job.lines,
  }));
  const message = rxBatchMessage(batch);
  const hasOptician = batch.some((job) => job.order.opticianName);
  const messageWithOptician = hasOptician
    ? rxBatchMessage(batch, { includeOptician: true })
    : null;

  return (
    <section
      aria-labelledby="rx-batch-heading"
      className="shadow-lift mb-6 rounded-2xl border border-emerald-200 bg-white p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="rx-batch-heading" className="font-semibold">
            Batch for the lab · {jobs.length}{" "}
            {jobs.length === 1 ? "order" : "orders"}
          </h2>
          <p className="text-navy-500 mt-1 text-sm">
            {jobs.map((job, i) => (
              <span key={job.order.id}>
                {i > 0 && ", "}
                {i + 1}. {formatRxNo(job.order.rx_no)}
                {job.order.patient_name ? ` (${job.order.patient_name})` : ""}
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RxBatchSendLink
            count={jobs.length}
            message={message}
            messageWithOptician={messageWithOptician}
          />
          <form action={clearRxBatchAction}>
            <button
              type="submit"
              className="text-navy-700 border-mist-300 hover:bg-mist-100 inline-flex h-10 items-center rounded-lg border bg-white px-3.5 text-sm font-medium transition-colors"
            >
              Clear batch
            </button>
          </form>
        </div>
      </div>
      <p className="text-navy-400 mt-3 text-xs">
        Clear the batch once the lab has the message.
      </p>
    </section>
  );
}
