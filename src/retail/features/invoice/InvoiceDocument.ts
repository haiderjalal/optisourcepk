import type { PDFImage } from "pdf-lib";

import { type Align, type Ink, MARGIN_BOTTOM, type PdfCanvas, ink, lineHeight } from "@/features/shop/pdf/pdfCanvas";
import { formatDate, formatMoney } from "@/retail/lib/format";
import type { Rx, RxEye, RxSource } from "@/retail/types/domain";

/**
 * The retail invoice: a single A5 page in the shop's own brand colour. Sent to
 * the customer over WhatsApp, so it stays short and readable on a phone.
 */

export interface InvoiceData {
  shop: {
    shop_name: string;
    tagline: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    logo_url: string | null;
    brand_color: string;
    currency: string;
    invoice_note: string | null;
  };
  order: {
    order_no: number;
    order_date: string;
    delivery_date: string | null;
    status: string;
    rx: Rx | null;
    rx_source: RxSource;
    prescribed_by: string | null;
    checked_by: string | null;
    subtotal: number;
    discount: number;
    total: number;
    remarks: string | null;
  };
  customer: { name: string; phone: string; address: string | null };
  items: { description: string; qty: number; price: number }[];
  paid: number;
}

export interface LogoImage {
  data: Buffer;
  format: "png" | "jpg";
}

const MUTED = "#5b6b7f";
const TEXT = "#0f1b2d";
const LINE = "#dfe4ea";
const PAID_FILL = "#0a8f73";
const WHITE = "#ffffff";

const BRAND_BAR_HEIGHT = 4;
const LOGO_SIZE = 38;
const LOGO_GAP = 8;
const BODY = 9;
const SMALL = 7;
const TABLE_HEAD = 7.5;
const TITLE = 15;
const HEADING = 11;
const SECTION_GAP = 14;
const FOOTER_BOTTOM = 24;
const FOOTER_RULE_PADDING = 8;
const BALANCE_PADDING = 6;
const TOTALS_OFFSET = 0.45;

/** Helvetica had no U+2212, so powers keep an ASCII hyphen. */
function power(n: number | null): string {
  if (n === null) return "-";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
}

function eyeCells(eye: RxEye): string[] {
  const plain = (v: number | string | null) => (v === null || v === "" ? "-" : String(v));
  return [
    power(eye.sph),
    power(eye.cyl),
    eye.axis === null ? "-" : `${eye.axis}`,
    power(eye.add),
    plain(eye.prism),
    plain(eye.pd),
    plain(eye.hd),
  ];
}

const RX_HEAD = ["", "SPH", "CYL", "AXIS", "ADD", "PRISM", "PD", "HD"];
const RX_SHARES = [9, 13, 13, 13, 13, 13, 13, 13];
const ITEM_SHARES = [62, 10, 28];

interface Span {
  x: number;
  width: number;
}

interface RowCell {
  text: string;
  align: Align;
  bold?: boolean;
  color?: Ink;
}

interface RowStyle {
  size: number;
  padY: number;
  ruleWidth: number;
}

interface TotalsFigures {
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  balance: number;
}

export function drawRetailInvoice(c: PdfCanvas, data: InvoiceData, logo: PDFImage | null): void {
  const { shop, order } = data;
  const money = (n: number) => formatMoney(Number(n), shop.currency);
  const brand = ink(shop.brand_color);
  const balance = Math.max(0, Number(order.total) - Number(data.paid));

  c.addPage({ size: "A5" });
  c.rect(0, 0, c.right + c.left, BRAND_BAR_HEIGHT, brand);

  drawHeader(c, data, logo, brand);
  drawContact(c, shop);
  drawParties(c, data);
  if (order.rx) drawPrescription(c, data, order.rx);
  drawItems(c, data.items, money);
  drawTotals(c, { subtotal: order.subtotal, discount: order.discount, total: order.total, paid: data.paid, balance }, brand, money);
  if (order.remarks) drawRemarks(c, order.remarks);
  drawFooter(c, shop.invoice_note, shop.shop_name);
}

function drawHeader(c: PdfCanvas, data: InvoiceData, logo: PDFImage | null, brand: Ink): void {
  const { shop, order } = data;
  const top = c.top;
  const offset = logo ? LOGO_SIZE + LOGO_GAP : 0;
  if (logo) c.image(logo, c.left, top, LOGO_SIZE, LOGO_SIZE);

  const nameWidth = c.width * 0.62 - offset;
  let leftY = top;
  leftY += c.paragraph(shop.shop_name, c.left + offset, nameWidth, leftY, {
    font: c.bold,
    size: TITLE,
    color: ink(TEXT),
  });
  if (shop.tagline) {
    leftY += c.paragraph(shop.tagline, c.left + offset, nameWidth, leftY, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
    });
  }

  let rightY = top;
  c.text("INVOICE", c.right, rightY, { font: c.bold, size: HEADING, color: brand, align: "right" });
  rightY += lineHeight(HEADING);
  c.text(`#${order.order_no}`, c.right, rightY, { font: c.regular, size: HEADING, color: ink(TEXT), align: "right" });
  rightY += lineHeight(HEADING);
  c.text(formatDate(order.order_date), c.right, rightY, { font: c.regular, size: BODY, color: ink(MUTED), align: "right" });
  rightY += lineHeight(BODY);

  c.top = top + Math.max(logo ? LOGO_SIZE : 0, leftY - top, rightY - top);
}

function drawContact(c: PdfCanvas, shop: InvoiceData["shop"]): void {
  const line = [shop.phone, shop.email, shop.address].filter(Boolean).join("  ·  ");
  if (!line) return;
  c.top += 6;
  c.top += c.paragraph(line, c.left, c.width, c.top, { font: c.regular, size: BODY, color: ink(MUTED) });
}

function drawParties(c: PdfCanvas, data: InvoiceData): void {
  c.top += SECTION_GAP;
  c.hLine(c.left, c.right, c.top, 1, ink(LINE));
  c.top += 10;

  const start = c.top;
  const labelHeight = lineHeight(SMALL) + 3;
  const leftWidth = c.width * 0.6;

  c.text("BILLED TO", c.left, start, { font: c.regular, size: SMALL, color: ink(MUTED) });
  let leftY = start + labelHeight;
  leftY += c.paragraph(data.customer.name, c.left, leftWidth, leftY, { font: c.bold, size: BODY, color: ink(TEXT) });
  leftY += c.paragraph(data.customer.phone, c.left, leftWidth, leftY, { font: c.regular, size: BODY, color: ink(TEXT) });
  if (data.customer.address) {
    leftY += c.paragraph(data.customer.address, c.left, leftWidth, leftY, { font: c.regular, size: BODY, color: ink(MUTED) });
  }

  c.text("DELIVERY", c.right, start, { font: c.regular, size: SMALL, color: ink(MUTED), align: "right" });
  c.text(formatDate(data.order.delivery_date), c.right, start + labelHeight, {
    font: c.bold,
    size: BODY,
    color: ink(TEXT),
    align: "right",
  });

  c.top = Math.max(leftY, start + labelHeight + lineHeight(BODY));
}

function drawPrescription(c: PdfCanvas, data: InvoiceData, rx: Rx): void {
  c.top += SECTION_GAP;
  c.text("PRESCRIPTION", c.left, c.top, { font: c.regular, size: SMALL, color: ink(MUTED) });
  c.top += lineHeight(SMALL) + 3;

  const spans = spansFor(c, RX_SHARES);
  const head: RowCell[] = RX_HEAD.map((text) => ({ text, align: "left", color: ink(MUTED) }));
  drawRow(c, spans, head, { size: TABLE_HEAD, padY: 3, ruleWidth: 1 }, () => undefined);

  for (const eye of ["r", "l"] as const) {
    const cells: RowCell[] = [
      { text: eye.toUpperCase(), align: "left", bold: true },
      ...eyeCells(rx[eye]).map((text) => ({ text, align: "left" as const })),
    ];
    drawRow(c, spans, cells, { size: BODY, padY: 5, ruleWidth: 0.5 }, () => undefined);
  }

  const signed = [
    data.order.prescribed_by && `Prescribed by ${data.order.prescribed_by}`,
    data.order.checked_by && `Checked by ${data.order.checked_by}`,
  ].filter(Boolean);
  if (signed.length > 0) {
    c.top += 4;
    c.top += c.paragraph(signed.join("  ·  "), c.left, c.width, c.top, { font: c.regular, size: BODY, color: ink(MUTED) });
  }
}

function drawItems(c: PdfCanvas, items: InvoiceData["items"], money: (n: number) => string): void {
  c.top += SECTION_GAP;
  const spans = spansFor(c, ITEM_SHARES);
  const head: RowCell[] = [
    { text: "Item", align: "left", color: ink(MUTED) },
    { text: "Qty", align: "right", color: ink(MUTED) },
    { text: "Amount", align: "right", color: ink(MUTED) },
  ];
  const repeatHead = (): void => drawRow(c, spans, head, { size: TABLE_HEAD, padY: 3, ruleWidth: 1 }, repeatHead);
  repeatHead();

  for (const item of items) {
    const cells: RowCell[] = [
      { text: item.description, align: "left" },
      { text: String(item.qty), align: "right" },
      { text: money(item.qty * Number(item.price)), align: "right" },
    ];
    drawRow(c, spans, cells, { size: BODY, padY: 5, ruleWidth: 0.5 }, repeatHead);
  }
}

function drawTotals(c: PdfCanvas, figures: TotalsFigures, brand: Ink, money: (n: number) => string): void {
  c.top += 10;
  const x = c.left + c.width * TOTALS_OFFSET;
  const width = c.width * (1 - TOTALS_OFFSET);
  const rowGap = 3;

  const line = (label: string, value: string, emphasis: boolean): void => {
    c.text(label, x, c.top, { font: emphasis ? c.bold : c.regular, size: BODY, color: ink(emphasis ? TEXT : MUTED) });
    c.text(value, x + width, c.top, { font: emphasis ? c.bold : c.regular, size: BODY, color: ink(TEXT), align: "right" });
    c.top += lineHeight(BODY) + rowGap;
  };

  line("Subtotal", money(figures.subtotal), false);
  if (Number(figures.discount) > 0) line("Discount", `-${money(figures.discount)}`, false);

  c.hLine(x, x + width, c.top, 1, ink(LINE));
  c.top += 3;
  line("Total", money(figures.total), true);
  line("Paid", money(figures.paid), false);

  c.top += 4;
  const boxHeight = 2 * BALANCE_PADDING + lineHeight(BODY);
  c.rect(x, c.top, width, boxHeight, figures.balance > 0 ? brand : ink(PAID_FILL));
  const textTop = c.top + BALANCE_PADDING;
  c.text(figures.balance > 0 ? "Balance due" : "Fully paid", x + BALANCE_PADDING, textTop, {
    font: c.bold,
    size: BODY,
    color: ink(WHITE),
  });
  c.text(money(figures.balance), x + width - BALANCE_PADDING, textTop, {
    font: c.bold,
    size: BODY,
    color: ink(WHITE),
    align: "right",
  });
  c.top += boxHeight;
}

function drawRemarks(c: PdfCanvas, remarks: string): void {
  c.top += SECTION_GAP;
  c.text("REMARKS", c.left, c.top, { font: c.regular, size: SMALL, color: ink(MUTED) });
  c.top += lineHeight(SMALL) + 3;
  c.top += c.paragraph(remarks, c.left, c.width, c.top, { font: c.regular, size: BODY, color: ink(TEXT) });
}

/**
 * The note and the thank-you line, at the foot of the page. Room is reserved
 * first, so the invoice moves to a new page rather than running into the footer.
 */
function drawFooter(c: PdfCanvas, note: string | null, shopName: string): void {
  const noteHeight = note ? lineHeight(BODY) + 4 : 0;
  const footerHeight = FOOTER_RULE_PADDING + noteHeight + lineHeight(BODY);
  // `ensure` keeps MARGIN_BOTTOM clear, which is 16pt more than the footer's own
  // bottom offset. Reserving the footer minus that gap makes content stop above
  // the footer's rule.
  c.ensure(footerHeight - (MARGIN_BOTTOM - FOOTER_BOTTOM));

  const ruleTop = c.height - FOOTER_BOTTOM - footerHeight;
  c.hLine(c.left, c.right, ruleTop, 1, ink(LINE));
  let y = ruleTop + FOOTER_RULE_PADDING;
  if (note) {
    y += c.paragraph(note, c.left, c.width, y, { font: c.regular, size: BODY, color: ink(MUTED) }) + 4;
  }
  c.text(`Thank you for choosing ${shopName}.`, c.left + c.width / 2, y, {
    font: c.regular,
    size: BODY,
    color: ink(MUTED),
    align: "center",
  });
}

/** Column positions for a row of percentage shares across the printable width. */
function spansFor(c: PdfCanvas, shares: number[]): Span[] {
  const unit = c.width / 100;
  let x = c.left;
  return shares.map((share) => {
    const span = { x, width: share * unit };
    x += span.width;
    return span;
  });
}

function rowHeight(c: PdfCanvas, spans: Span[], cells: RowCell[], style: RowStyle): number {
  const lines = cells.reduce((max, cell, index) => {
    const span = spans[index];
    if (!span) return max;
    return Math.max(max, c.lineCount(cell.text, cell.bold ? c.bold : c.regular, style.size, span.width));
  }, 1);
  return lines * lineHeight(style.size) + 2 * style.padY;
}

/** One row: text in each column, a rule along its foot. Wraps and never splits. */
function drawRow(c: PdfCanvas, spans: Span[], cells: RowCell[], style: RowStyle, onNewPage: () => void): void {
  const height = rowHeight(c, spans, cells, style);
  c.ensure(height, onNewPage);
  const top = c.top;

  cells.forEach((cell, index) => {
    const span = spans[index];
    if (!span) return;
    c.paragraph(cell.text, span.x, span.width, top + style.padY, {
      font: cell.bold ? c.bold : c.regular,
      size: style.size,
      color: cell.color ?? ink(TEXT),
      align: cell.align,
    });
  });
  c.hLine(c.left, c.right, top + height, style.ruleWidth, ink(LINE));
  c.top = top + height;
}
