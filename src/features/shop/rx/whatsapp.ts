import type { Order } from "@/types/database";

/**
 * WhatsApp messages for an RX job: the order to the lab, and "ready" to the
 * shop. Pure, so the order page and the check build the same text.
 *
 * These are wa.me share links — WhatsApp opens with the message typed, the
 * operator picks the contact and presses send. Nothing is sent from here.
 */

export interface RxMessageOrder {
  rxNo: number | null;
  patientName: string | null;
  opticianName: string | null;
  labOrderNo: string | null;
  lensType: string | null;
  frameMaterial: string | null;
  frameType: string | null;
  /** The job's notes, passed to the lab as typed. */
  notes?: string | null;
  shopName: string;
  invoiceNo: number | null;
  amount: number | null;
}

export interface RxMessageLine {
  eye: string | null;
  sph: number | null;
  cyl: number | null;
  ax: number | null;
  add_power: number | null;
  product_name: string;
  rx_dia: string | null;
  rx_base: string | null;
  rx_fitting_height: string | null;
  rx_prism: string | null;
  rx_ipd: string | null;
}

/**
 * A WhatsApp share link: WhatsApp opens with the message typed. Without a
 * number the operator chooses the chat — who it goes to is their call, not the
 * system's. Give a number (international form, no "+") to open that chat.
 */
export function whatsappLink(text: string, number?: string): string {
  return `https://wa.me/${number ?? ""}?text=${encodeURIComponent(text)}`;
}

const rxNo = (n: number | null) =>
  n === null ? "RX" : `RX-${String(n).padStart(4, "0")}`;

function power(value: number | null): string {
  if (value === null) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

function eyeLine(line: RxMessageLine): string {
  const parts = [`SPH ${power(line.sph)}`];
  if (line.cyl !== null) parts.push(`CYL ${power(line.cyl)}`);
  if (line.ax !== null) parts.push(`AXIS ${line.ax}`);
  if (line.add_power !== null) parts.push(`ADD ${power(line.add_power)}`);
  return `${line.eye === "L" ? "L.E" : "R.E"}: ${parts.join("  ")}`;
}

/** Dia, fitting height, base, prism and IPD for one eye, when any is given. */
function fittingLine(line: RxMessageLine): string | null {
  const parts = [
    line.rx_dia && `Dia ${line.rx_dia}`,
    line.rx_fitting_height && `Fitting height ${line.rx_fitting_height}`,
    line.rx_base && `Base ${line.rx_base}`,
    line.rx_prism && `Prism ${line.rx_prism}`,
    line.rx_ipd && `IPD ${line.rx_ipd}`,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return `     ${parts.join("  ")}`;
}

const capital = (v: string | null) =>
  v ? v.charAt(0).toUpperCase() + v.slice(1) : null;

/** One RX job's lines for the lab: lens type, both eyes, lens and frame. */
function jobBlock(
  order: RxMessageOrder,
  lines: RxMessageLine[],
): (string | null)[] {
  const rank = (l: RxMessageLine) => (l.eye === "R" ? 0 : 1);
  const eyes = [...lines].sort((a, b) => rank(a) - rank(b));
  const frame = [capital(order.frameMaterial), capital(order.frameType)]
    .filter(Boolean)
    .join(", ");

  return [
    order.lensType ? `Lens type: ${order.lensType.toUpperCase()}` : null,
    "",
    ...eyes.flatMap((line) => [eyeLine(line), fittingLine(line)]),
    "",
    `Lens: ${lines[0]?.product_name ?? "—"}`,
    frame ? `Frame: ${frame}` : null,
    order.notes?.trim() ? `Notes: ${order.notes.trim()}` : null,
  ];
}

/**
 * The job as the lab needs it: no prices, no tint reason (that is for our
 * records), and the optician only when the operator chooses to send it.
 */
export function labMessage(
  order: RxMessageOrder,
  lines: RxMessageLine[],
  { includeOptician = false }: { includeOptician?: boolean } = {},
): string {
  return [
    `*${rxNo(order.rxNo)}*`,
    order.labOrderNo ? `Lab order: ${order.labOrderNo}` : null,
    includeOptician && order.opticianName
      ? `Optician: ${order.opticianName}`
      : null,
    order.patientName ? `Patient: ${order.patientName}` : null,
    ...jobBlock(order, lines),
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export interface RxMessageJob {
  order: RxMessageOrder;
  lines: RxMessageLine[];
}

/**
 * Every job for one patient booked the same day, in one message: the patient
 * once, then each job under its own RX number. One job reads exactly as
 * `labMessage`.
 */
export function patientLabMessage(
  jobs: RxMessageJob[],
  { includeOptician = false }: { includeOptician?: boolean } = {},
): string {
  if (jobs.length === 0) return "";
  if (jobs.length === 1) {
    return labMessage(jobs[0].order, jobs[0].lines, { includeOptician });
  }

  const first = jobs[0].order;
  return [
    includeOptician && first.opticianName
      ? `Optician: ${first.opticianName}`
      : null,
    first.patientName ? `Patient: ${first.patientName}` : null,
    `${jobs.length} orders`,
    ...jobs.flatMap((job) => [
      "",
      `*${rxNo(job.order.rxNo)}*`,
      job.order.labOrderNo ? `Lab order: ${job.order.labOrderNo}` : null,
      ...jobBlock(job.order, job.lines),
    ]),
  ]
    .filter((line) => line !== null)
    .join("\n");
}

/** To the shop: the lens is back and ready, with the amount if invoiced. */
export function shopMessage(order: RxMessageOrder): string {
  return [
    `Assalam-o-Alaikum, ${order.shopName}.`,
    `Your RX order *${rxNo(order.rxNo)}*${order.patientName ? ` for ${order.patientName}` : ""} is back from the lab and ready.`,
    order.invoiceNo !== null && order.amount !== null
      ? `Invoice ${order.invoiceNo}: Rs ${order.amount.toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`
      : null,
    "Thank you.",
  ]
    .filter((line) => line !== null)
    .join("\n");
}

/** The order fields the WhatsApp messages need, read from a saved RX order. */
export function rxMessageOrderFrom(
  order: Order,
  shopName: string,
): RxMessageOrder {
  return {
    rxNo: order.rx_no,
    patientName: order.patient_name,
    opticianName: order.order_by_name,
    labOrderNo: order.lab_order_no,
    lensType: order.rx_lens_type,
    frameMaterial: order.frame_material,
    frameType: order.frame_type,
    notes: order.notes,
    shopName,
    invoiceNo: order.invoice_no,
    amount: order.amount_incl_tax,
  };
}

/**
 * One saved batch of RX orders from any patients, in one message to the lab.
 * Each order carries its place in the batch (1, 2, 3…) in the order it was saved.
 */
export function rxBatchMessage(
  jobs: RxMessageJob[],
  { includeOptician = false }: { includeOptician?: boolean } = {},
): string {
  if (jobs.length === 0) return "";

  return [
    `${jobs.length} RX ${jobs.length === 1 ? "order" : "orders"}`,
    ...jobs.flatMap((job, index) => [
      "",
      `*${index + 1}. ${rxNo(job.order.rxNo)}*`,
      job.order.labOrderNo ? `Lab order: ${job.order.labOrderNo}` : null,
      includeOptician && job.order.opticianName
        ? `Optician: ${job.order.opticianName}`
        : null,
      job.order.patientName ? `Patient: ${job.order.patientName}` : null,
      ...jobBlock(job.order, job.lines),
    ]),
  ]
    .filter((line) => line !== null)
    .join("\n");
}
