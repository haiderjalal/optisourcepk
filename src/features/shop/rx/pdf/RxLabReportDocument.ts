import type { PDFImage } from "pdf-lib";

import {
  type Align,
  type Ink,
  type PdfCanvas,
  ink,
  lineHeight,
} from "@/features/shop/pdf/pdfCanvas";
import { MUTED, NAVY, RULE } from "@/features/shop/pdf/theme";

import type { RxLabPdfModel, RxLabPdfRow } from "./model";

/**
 * The RX lab report as a PDF, drawn onto a `PdfCanvas`: one line per RX order,
 * then the totals. The same family as the invoice and the ledger, so the
 * report reads the same every time it is printed.
 */

const BODY = 8;
const SMALL = 7;
const CELL_PADDING = 4;
const HEAD_PADDING_Y = 3;
const ROW_PADDING_Y = 2.5;
const TOTAL_PADDING_Y = 3;
const LOGO_WIDTH = 40;
const LOGO_HEIGHT = 26;
const LOGO_GAP = 10;
const RIGHT_BLOCK_WIDTH = 230;
const ROW_RULE = "#d9e0ea";
const HEAD_FILL = "#eef2f7";
const TOTAL_FILL = "#f7f9fc";
const AMBER = "#b45309";

interface Column {
  label: string;
  share: number;
  align: Align;
}

const COLUMNS: Column[] = [
  { label: "RX no.", share: 9, align: "left" },
  // Wide enough for "21-Oct-2026" on one line.
  { label: "Date", share: 13, align: "left" },
  { label: "Lab order no.", share: 11, align: "left" },
  { label: "Lab", share: 10, align: "left" },
  { label: "Patient / shop", share: 24, align: "left" },
  { label: "Lenses", share: 7, align: "right" },
  { label: "Purchase", share: 13, align: "right" },
  { label: "Sale", share: 13, align: "right" },
];

interface Cell {
  x: number;
  width: number;
}

function tableGeometry(c: PdfCanvas): Cell[] {
  const unit = c.width / 100;
  let x = c.left;
  return COLUMNS.map((column) => {
    const cell = { x, width: column.share * unit };
    x += column.share * unit;
    return cell;
  });
}

/** What one table cell prints: a main line, and an optional smaller line under it. */
interface CellText {
  main: string;
  sub?: string;
  color: Ink;
  subColor: Ink;
}

function cellsOf(row: RxLabPdfRow): CellText[] {
  const muted = ink(MUTED);
  const navy = ink(NAVY);
  // A voided order stays on the page, in muted ink, as the screen shows it.
  const body = row.voided ? muted : navy;
  return [
    { main: row.rxNo, sub: row.voided ? "Void" : undefined, color: body, subColor: muted },
    { main: row.date, color: body, subColor: muted },
    { main: row.labOrderNo, color: body, subColor: muted },
    { main: row.lab, color: body, subColor: muted },
    { main: row.patient, sub: row.shop, color: body, subColor: muted },
    { main: row.lenses, color: body, subColor: muted },
    {
      main: row.purchase,
      color: row.purchaseMissing ? ink(AMBER) : body,
      subColor: muted,
    },
    { main: row.sale, color: body, subColor: muted },
  ];
}

export function drawRxLabReport(
  c: PdfCanvas,
  model: RxLabPdfModel,
  logo: PDFImage | null,
): void {
  c.setFooter(`${model.company.name} · ${model.company.phone}`);
  c.addPage();

  drawHeader(c, model, logo);
  drawRows(c, model);

  c.top += 4;
  const note =
    "Amounts in Rs. Purchase is what the lab charges and sale is what the shop bills, each summed over the lenses of the order.";
  c.top += c.paragraph(note, c.left, c.width, c.top, {
    font: c.regular,
    size: SMALL,
    color: ink(MUTED),
  });
  for (const extra of model.notes) {
    c.ensure(lineHeight(SMALL) + 4);
    c.top += 4;
    c.top += c.paragraph(extra, c.left, c.width, c.top, {
      font: c.regular,
      size: SMALL,
      color: ink(MUTED),
    });
  }
}

function drawHeader(c: PdfCanvas, model: RxLabPdfModel, logo: PDFImage | null): void {
  const top = c.top;
  const offset = logo ? LOGO_WIDTH + LOGO_GAP : 0;
  if (logo) c.image(logo, c.left, top, LOGO_WIDTH, LOGO_HEIGHT);

  const textX = c.left + offset;
  const textWidth = c.width - offset - RIGHT_BLOCK_WIDTH;
  let y = top;
  c.text(model.company.name, textX, y, { font: c.bold, size: 10, color: ink(NAVY) });
  y += lineHeight(10) + 2;
  for (const line of [model.company.address, model.company.phone]) {
    y += c.paragraph(line, textX, textWidth, y, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
    });
  }

  c.text("RX LAB REPORT", c.right, top, {
    font: c.bold,
    size: 12,
    color: ink(NAVY),
    align: "right",
  });
  c.text(model.period, c.right, top + lineHeight(12) + 3, {
    font: c.regular,
    size: BODY,
    color: ink(MUTED),
    align: "right",
  });

  const rightHeight = lineHeight(12) + 3 + lineHeight(BODY);
  c.top = top + Math.max(logo ? LOGO_HEIGHT : 0, y - top, rightHeight) + 14;
}

function drawTableHead(c: PdfCanvas): void {
  const top = c.top;
  const height = 2 * HEAD_PADDING_Y + lineHeight(BODY);
  c.rect(c.left, top, c.width, height, ink(HEAD_FILL));
  c.hLine(c.left, c.right, top, 1, ink(RULE));
  c.hLine(c.left, c.right, top + height, 1, ink(RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  const geometry = tableGeometry(c);
  COLUMNS.forEach((column, index) => {
    const cell = geometry[index];
    if (!cell) return;
    c.paragraph(column.label, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, top + HEAD_PADDING_Y, {
      font: c.bold,
      size: BODY,
      color: ink(NAVY),
      align: column.align,
    });
  });
  c.top = top + height;
}

function rowHeight(c: PdfCanvas, row: RxLabPdfRow): number {
  const geometry = tableGeometry(c);
  const texts = cellsOf(row);
  let tallest = 0;
  texts.forEach((text, index) => {
    const cell = geometry[index];
    if (!cell) return;
    const width = cell.width - 2 * CELL_PADDING;
    const mainLines = c.lineCount(text.main, c.regular, BODY, width);
    const subHeight = text.sub ? lineHeight(SMALL) : 0;
    tallest = Math.max(tallest, mainLines * lineHeight(BODY) + subHeight);
  });
  return tallest + 2 * ROW_PADDING_Y;
}

function drawRow(c: PdfCanvas, row: RxLabPdfRow, height: number): void {
  const top = c.top;
  const geometry = tableGeometry(c);
  c.hLine(c.left, c.right, top + height, 0.5, ink(ROW_RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  cellsOf(row).forEach((text, index) => {
    const cell = geometry[index];
    const column = COLUMNS[index];
    if (!cell || !column) return;
    const x = cell.x + CELL_PADDING;
    const width = cell.width - 2 * CELL_PADDING;
    const used = c.paragraph(text.main, x, width, top + ROW_PADDING_Y, {
      font: c.regular,
      size: BODY,
      color: text.color,
      align: column.align,
    });
    if (text.sub) {
      c.paragraph(text.sub, x, width, top + ROW_PADDING_Y + used, {
        font: c.regular,
        size: SMALL,
        color: text.subColor,
        align: column.align,
      });
    }
  });
  c.top = top + height;
}

function drawRows(c: PdfCanvas, model: RxLabPdfModel): void {
  c.ensure(2 * HEAD_PADDING_Y + lineHeight(BODY));
  drawTableHead(c);

  if (model.rows.length === 0) {
    const height = 28 + lineHeight(BODY);
    c.ensure(height);
    c.text("No RX orders dated in this range.", c.left + c.width / 2, c.top + 14, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
      align: "center",
    });
    c.top += height;
    return;
  }

  for (const row of model.rows) {
    const height = rowHeight(c, row);
    c.ensure(height, () => drawTableHead(c));
    drawRow(c, row, height);
  }
  drawTotals(c, model);
}

function drawTotals(c: PdfCanvas, model: RxLabPdfModel): void {
  const height = 2 * TOTAL_PADDING_Y + lineHeight(BODY);
  c.ensure(height);
  const top = c.top;
  const geometry = tableGeometry(c);
  c.rect(c.left, top, c.width, height, ink(TOTAL_FILL));
  c.hLine(c.left, c.right, top + height, 1, ink(RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  const labelCell = geometry[0];
  const lenses = geometry[5];
  if (labelCell && lenses) {
    c.text(model.totals.label, labelCell.x + CELL_PADDING, top + TOTAL_PADDING_Y, {
      font: c.bold,
      size: BODY,
      color: ink(NAVY),
    });
  }
  const values = [model.totals.lenses, model.totals.purchase, model.totals.sale];
  values.forEach((value, index) => {
    const cell = geometry[5 + index];
    if (!cell) return;
    c.paragraph(value, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, top + TOTAL_PADDING_Y, {
      font: c.bold,
      size: BODY,
      color: ink(NAVY),
      align: "right",
    });
  });
  c.top = top + height;
}
