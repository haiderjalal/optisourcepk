import type { PDFImage } from "pdf-lib";

import {
  type Align,
  type PdfCanvas,
  ink,
  lineHeight,
} from "@/features/shop/pdf/pdfCanvas";
import { MUTED, NAVY, RULE } from "@/features/shop/pdf/theme";

import type {
  InvoicePdfLine,
  InvoicePdfModel,
  InvoicePdfParty,
} from "./model";

/**
 * The OptiSource invoice, drawn onto a `PdfCanvas`.
 *
 * Reproduces the layout the trade already recognises: a small company header,
 * the invoice number twice, three party boxes, a line table carrying the
 * prescription columns, and a totals block. Column widths are fixed
 * percentages so an invoice looks the same every time it is printed.
 */

const BODY = 7.5;
const SMALL = 6.5;
const STRONG = 8.5;
const TITLE = 17;
const CELL_PADDING = 3;
const ROW_PADDING = 2.5;
const AMOUNT_PADDING = 1.8;
const TOTALS_WIDTH = 0.44;
const LABEL_WIDTH = 46;
const RIGHT_BLOCK_WIDTH = 130;
const ROW_RULE = "#d9e0ea";
const HEAD_FILL = "#eef2f7";
const PATIENT_FILL = "#f7f9fc";
const VOID_RED = "#c0392b";
const VOID_OPACITY = 0.16;

interface Column {
  key: keyof Omit<InvoicePdfLine, "patient" | "no">;
  label: string;
  /** Share of the table width, in percent. The shares sum to 100. */
  share: number;
  align: Align;
}

const COLUMNS: Column[] = [
  { key: "orderRef", label: "Ref", share: 14, align: "left" },
  { key: "product", label: "Product", share: 25, align: "left" },
  { key: "sph", label: "SPH", share: 7, align: "right" },
  { key: "cyl", label: "CYL", share: 7, align: "right" },
  { key: "ax", label: "AX", share: 5, align: "right" },
  { key: "add", label: "ADD", share: 6, align: "right" },
  { key: "price", label: "Price", share: 9, align: "right" },
  { key: "discount", label: "Discount", share: 8, align: "right" },
  { key: "qty", label: "Qty", share: 5, align: "right" },
  { key: "total", label: "Total", share: 11, align: "right" },
];

/** The "#" column is narrow and has no key of its own. */
const NUMBER_SHARE = 3;

interface Amount {
  label: string;
  value: string;
  strong?: boolean;
}

interface Cell {
  x: number;
  width: number;
}

/**
 * Cell positions across the table, from the printable width. Index 0 is the
 * "#" column; index n + 1 is `COLUMNS[n]`.
 */
function tableGeometry(c: PdfCanvas): Cell[] {
  const unit = c.width / 100;
  const shares = [NUMBER_SHARE, ...COLUMNS.map((column) => column.share)];
  let x = c.left;
  return shares.map((share) => {
    const cell = { x, width: share * unit };
    x += share * unit;
    return cell;
  });
}

export function drawInvoice(
  c: PdfCanvas,
  model: InvoicePdfModel,
  logo: PDFImage | null,
): void {
  c.setFooter(`${model.company.name} · ${model.company.phone}`);
  c.addPage();
  if (model.voided) drawVoidStamp(c);

  drawHeader(c, model, logo);
  drawCourier(c, model);
  drawTitle(c, model);
  drawParties(c, [model.orderBy, model.deliverTo, model.invoiceTo]);
  drawLines(c, model.lines);
  drawSummary(c, model);
  if (model.account.length > 0) drawAccount(c, model.account);
}

function drawVoidStamp(c: PdfCanvas): void {
  c.text("VOID", c.left + c.width / 2, 300, {
    font: c.bold,
    size: 60,
    color: ink(VOID_RED),
    align: "center",
    opacity: VOID_OPACITY,
  });
}

function drawHeader(c: PdfCanvas, model: InvoicePdfModel, logo: PDFImage | null): void {
  const top = c.top;
  let x = c.left;
  if (logo) {
    c.image(logo, x, top, 34, 22);
    x += 34 + 8;
  }

  const valueX = x + LABEL_WIDTH;
  const valueWidth = c.right - RIGHT_BLOCK_WIDTH - valueX;
  const rows: [string, string, boolean][] = [
    ["Company", model.company.name, true],
    ["Address", model.company.address, false],
    ["Phone", model.company.phone, false],
  ];
  let y = top;
  for (const [label, value, strong] of rows) {
    c.text(label, x, y, { font: c.regular, size: BODY, color: ink(MUTED) });
    const height = c.paragraph(value, valueX, valueWidth, y, {
      font: strong ? c.bold : c.regular,
      size: BODY,
      color: ink(NAVY),
    });
    y += Math.max(height, lineHeight(BODY)) + 1.5;
  }
  let rightY = top;
  c.text(`${model.title} ${model.documentNo}`, c.right, rightY, {
    font: c.bold,
    size: 9,
    color: ink(NAVY),
    align: "right",
  });
  rightY += lineHeight(9) + 2;
  c.text(model.issuedAt, c.right, rightY, {
    font: c.regular,
    size: BODY,
    color: ink(MUTED),
    align: "right",
  });
  rightY += lineHeight(BODY) + 2;
  if (model.priority !== "") {
    c.text(model.priority, c.right, rightY, {
      font: c.bold,
      size: BODY,
      color: ink(VOID_RED),
      align: "right",
    });
    rightY += lineHeight(BODY);
  }

  c.top = Math.max(top + (logo ? 22 : 0), y, rightY);
}

function drawCourier(c: PdfCanvas, model: InvoicePdfModel): void {
  const top = c.top + 4;
  const courierX = c.left + LABEL_WIDTH;
  const trackingLabelX = courierX + 150;
  const trackingValueX = trackingLabelX + LABEL_WIDTH;
  const style = { font: c.regular, size: BODY, color: ink(NAVY) };
  c.text("Courier", c.left, top, { font: c.regular, size: BODY, color: ink(MUTED) });
  c.text(model.courier || "—", courierX, top, style);
  c.text("Tracking", trackingLabelX, top, { font: c.regular, size: BODY, color: ink(MUTED) });
  c.text(model.trackingNo || "—", trackingValueX, top, style);
  c.top = top + lineHeight(BODY) + 1.5;
}

function drawTitle(c: PdfCanvas, model: InvoicePdfModel): void {
  c.top += 10;
  c.text(`${model.title} ${model.documentNo}`, c.left + c.width / 2, c.top, {
    font: c.bold,
    size: TITLE,
    color: ink(NAVY),
    align: "center",
  });
  c.top += lineHeight(TITLE) + 8;

  if (model.reference) {
    const height = c.paragraph(model.reference, c.left, c.width, c.top - 6, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
      align: "center",
    });
    c.top = c.top - 6 + height + 8;
  }
}

function partyHeight(c: PdfCanvas, party: InvoicePdfParty, width: number): number {
  const nameLines = c.lineCount(party.name, c.bold, 9, width);
  const addressLines = party.lines.length > 0
    ? c.lineCount(party.lines.join("\n"), c.regular, BODY, width)
    : 0;
  return (
    lineHeight(SMALL) +
    1 +
    nameLines * lineHeight(9) +
    2 +
    addressLines * lineHeight(BODY)
  );
}

function drawParties(c: PdfCanvas, parties: InvoicePdfParty[]): void {
  const labels = ["Order By", "Deliver To", "Invoice To"];
  const boxWidth = c.width / parties.length;
  const inner = boxWidth - 10;
  const contentHeight = Math.max(
    ...parties.map((party) => partyHeight(c, party, inner)),
  );
  const boxHeight = Math.max(contentHeight + 8, 40);
  const top = c.top;

  c.hLine(c.left, c.right, top, 1, ink(RULE));
  c.hLine(c.left, c.right, top + boxHeight, 1, ink(RULE));
  parties.forEach((party, index) => {
    const x = c.left + index * boxWidth;
    c.vLine(x, top, top + boxHeight, 1, ink(RULE));
    let y = top + 4;
    c.text(labels[index] ?? "", x + 5, y, {
      font: c.regular,
      size: SMALL,
      color: ink(MUTED),
    });
    y += lineHeight(SMALL) + 1;
    c.paragraph(party.name, x + 5, inner, y, {
      font: c.bold,
      size: 9,
      color: ink(NAVY),
    });
    y += c.lineCount(party.name, c.bold, 9, inner) * lineHeight(9) + 2;
    if (party.lines.length > 0) {
      c.paragraph(party.lines.join("\n"), x + 5, inner, y, {
        font: c.regular,
        size: BODY,
        color: ink(MUTED),
      });
    }
  });
  c.vLine(c.right, top, top + boxHeight, 1, ink(RULE));
  c.top = top + boxHeight;
}

function headHeight(): number {
  return CELL_PADDING + lineHeight(BODY) + CELL_PADDING;
}

function drawTableHead(c: PdfCanvas): void {
  const top = c.top;
  const height = headHeight();
  c.rect(c.left, top, c.width, height, ink(HEAD_FILL));
  c.hLine(c.left, c.right, top + height, 1, ink(RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  const style = { font: c.bold, size: BODY, color: ink(NAVY) };
  const headers: { label: string; align: Align }[] = [
    { label: "#", align: "left" },
    ...COLUMNS.map((column) => ({ label: column.label, align: column.align })),
  ];
  const geometry = tableGeometry(c);
  headers.forEach((header, index) => {
    const cell = geometry[index];
    if (!cell) return;
    c.paragraph(header.label, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, top + CELL_PADDING, {
      ...style,
      align: header.align,
    });
  });
  c.top = top + height;
}

function cellValue(line: InvoicePdfLine, column: Column): string {
  return line[column.key];
}

function rowHeight(c: PdfCanvas, line: InvoicePdfLine): number {
  const geometry = tableGeometry(c);
  let lines = 1;
  COLUMNS.forEach((column, index) => {
    const cell = geometry[index + 1];
    if (!cell) return;
    lines = Math.max(
      lines,
      c.lineCount(cellValue(line, column), c.regular, BODY, cell.width - 2 * CELL_PADDING),
    );
  });
  return lines * lineHeight(BODY) + 2 * ROW_PADDING;
}

function patientHeight(): number {
  return 2 * ROW_PADDING + lineHeight(BODY);
}

function drawPatientRow(c: PdfCanvas, patient: string): void {
  const top = c.top;
  const height = patientHeight();
  c.rect(c.left, top, c.width, height, ink(PATIENT_FILL));
  c.hLine(c.left, c.right, top + height, 0.5, ink(ROW_RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));
  const label = "Patient";
  c.text(label, c.left + CELL_PADDING, top + ROW_PADDING, {
    font: c.regular,
    size: BODY,
    color: ink(MUTED),
  });
  const labelWidth = c.regular.widthOfTextAtSize(label, BODY) + 4;
  c.text(patient, c.left + CELL_PADDING + labelWidth, top + ROW_PADDING, {
    font: c.bold,
    size: BODY,
    color: ink(NAVY),
  });
  c.top = top + height;
}

function drawLineRow(c: PdfCanvas, line: InvoicePdfLine): void {
  const top = c.top;
  const height = rowHeight(c, line);
  const geometry = tableGeometry(c);
  c.hLine(c.left, c.right, top + height, 0.5, ink(ROW_RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  const values: { value: string; align: Align; index: number }[] = [
    { value: String(line.no), align: "left", index: 0 },
    ...COLUMNS.map((column, index) => ({
      value: cellValue(line, column),
      align: column.align,
      index: index + 1,
    })),
  ];
  for (const { value, align, index } of values) {
    const cell = geometry[index];
    if (!cell) continue;
    c.paragraph(value, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, top + ROW_PADDING, {
      font: c.regular,
      size: BODY,
      color: ink(NAVY),
      align,
    });
  }
  c.top = top + height;
}

function drawLines(c: PdfCanvas, lines: InvoicePdfLine[]): void {
  c.ensure(headHeight());
  drawTableHead(c);
  for (const line of lines) {
    const needed =
      (line.patient ? patientHeight() : 0) + rowHeight(c, line);
    c.ensure(needed, () => drawTableHead(c));
    if (line.patient) drawPatientRow(c, line.patient);
    drawLineRow(c, line);
  }
}

function amountRowHeight(amount: Amount): number {
  return amount.strong
    ? 2 + 3 + 2 * AMOUNT_PADDING + lineHeight(STRONG)
    : 2 * AMOUNT_PADDING + lineHeight(BODY);
}

function amountRowsHeight(amounts: Amount[]): number {
  return amounts.reduce((sum, amount) => sum + amountRowHeight(amount), 0);
}

function drawAmountRows(
  c: PdfCanvas,
  amounts: Amount[],
  x: number,
  width: number,
  top: number,
): void {
  let y = top;
  for (const amount of amounts) {
    if (amount.strong) {
      y += 2;
      c.hLine(x, x + width, y, 1, ink(RULE));
      y += 3;
    }
    const size = amount.strong ? STRONG : BODY;
    const style = {
      font: amount.strong ? c.bold : c.regular,
      size,
      color: ink(NAVY),
    };
    const textTop = y + AMOUNT_PADDING;
    c.text(amount.label, x, textTop, { ...style, align: "left" });
    c.text(amount.value, x + width, textTop, { ...style, align: "right" });
    y = textTop + lineHeight(size) + AMOUNT_PADDING;
  }
}

function drawSummary(c: PdfCanvas, model: InvoicePdfModel): void {
  const qtyHeight = 2 + lineHeight(BODY) + 2;
  const totalsHeight = amountRowsHeight(model.totals);
  const height = 6 + Math.max(qtyHeight, totalsHeight);
  c.ensure(height);

  const top = c.top + 6;
  const totalsWidth = c.width * TOTALS_WIDTH;
  const totalsX = c.right - totalsWidth;

  const labelStyle = { font: c.regular, size: BODY, color: ink(MUTED) };
  const valueStyle = { font: c.bold, size: BODY, color: ink(NAVY) };
  let x = c.left;
  const qtyTop = top + 2;
  c.text("Order Qty:", x, qtyTop, labelStyle);
  x += c.regular.widthOfTextAtSize("Order Qty:", BODY) + 4;
  c.text(model.orderQty, x, qtyTop, valueStyle);
  x += c.bold.widthOfTextAtSize(model.orderQty, BODY) + 14;
  c.text("Lens Qty:", x, qtyTop, labelStyle);
  x += c.regular.widthOfTextAtSize("Lens Qty:", BODY) + 4;
  c.text(model.lensQty, x, qtyTop, valueStyle);

  drawAmountRows(c, model.totals, totalsX, totalsWidth, top);
  c.top = top + Math.max(qtyHeight, totalsHeight);
}

function drawAccount(c: PdfCanvas, rows: Amount[]): void {
  const width = c.width * TOTALS_WIDTH;
  const x = c.right - width;
  const titleHeight = lineHeight(SMALL) + 2;
  const height = 4 + titleHeight + amountRowsHeight(rows) + 4;
  c.ensure(8 + height);

  const top = c.top + 8;
  c.rect(x, top, width, height, ink(PATIENT_FILL));
  c.hLine(x, x + width, top, 1, ink(RULE));
  c.hLine(x, x + width, top + height, 1, ink(RULE));
  c.vLine(x, top, top + height, 1, ink(RULE));
  c.vLine(x + width, top, top + height, 1, ink(RULE));

  const inner = x + 6;
  const innerWidth = width - 12;
  c.text("Account Summary", inner, top + 4, {
    font: c.regular,
    size: SMALL,
    color: ink(MUTED),
  });
  drawAmountRows(c, rows, inner, innerWidth, top + 4 + titleHeight);
  c.top = top + height;
}
