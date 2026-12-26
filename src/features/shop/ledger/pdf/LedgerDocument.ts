import type { PDFImage } from "pdf-lib";

import {
  type Align,
  type PdfCanvas,
  ink,
  lineHeight,
} from "@/features/shop/pdf/pdfCanvas";
import { MUTED, NAVY, RULE } from "@/features/shop/pdf/theme";

import type { LedgerPdfModel, LedgerPdfRow } from "./model";

/**
 * The customer ledger as a statement of account, drawn onto a `PdfCanvas`.
 *
 * The same family as the invoice: a company header, the account it is for, a
 * row of headline figures, then one dated line per entry with its running
 * balance. Column widths are fixed percentages that sum to 100, so the table
 * reads the same every time it is printed.
 */

const BODY = 8;
const SMALL = 7;
const CELL_PADDING = 4;
const BOX_PADDING_X = 7;
const BOX_PADDING_Y = 5;
const ROW_PADDING_Y = 2.5;
const HEAD_PADDING_Y = 3;
const LOGO_WIDTH = 40;
const LOGO_HEIGHT = 26;
const LOGO_GAP = 10;
const RIGHT_BLOCK_WIDTH = 170;
const CLOSING_WEIGHT = 1.2;
const ROW_RULE = "#d9e0ea";
const HEAD_FILL = "#eef2f7";
const CLOSING_FILL = "#f7f9fc";

interface Column {
  key: "date" | "detail" | "debit" | "credit" | "balance";
  label: string;
  share: number;
  align: Align;
}

const COLUMNS: Column[] = [
  { key: "date", label: "Date", share: 13, align: "left" },
  { key: "detail", label: "Detail", share: 47, align: "left" },
  { key: "debit", label: "Debit", share: 13, align: "right" },
  { key: "credit", label: "Credit", share: 13, align: "right" },
  { key: "balance", label: "Balance", share: 14, align: "right" },
];

interface Cell {
  x: number;
  width: number;
}

/** Cell positions across the table. Each column's `share` is a percentage. */
function tableGeometry(c: PdfCanvas): Cell[] {
  const unit = c.width / 100;
  let x = c.left;
  return COLUMNS.map((column) => {
    const cell = { x, width: column.share * unit };
    x += column.share * unit;
    return cell;
  });
}

export function drawLedger(
  c: PdfCanvas,
  model: LedgerPdfModel,
  logo: PDFImage | null,
): void {
  c.setFooter(`${model.company.name} · ${model.company.phone}`);
  c.addPage();

  drawHeader(c, model, logo);
  drawAccount(c, model);
  drawSummary(c, model);
  drawRows(c, model);

  c.ensure(lineHeight(SMALL) + 10);
  c.top += 10;
  const noteHeight = c.paragraph(
    "Amounts in Rs. A positive balance is what the shop owes. Negative means they are in credit.",
    c.left,
    c.width,
    c.top,
    { font: c.regular, size: SMALL, color: ink(MUTED) },
  );
  c.top += noteHeight;
}

function drawHeader(c: PdfCanvas, model: LedgerPdfModel, logo: PDFImage | null): void {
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
  const leftHeight = y - top;

  let rightY = top;
  c.text("STATEMENT OF ACCOUNT", c.right, rightY, {
    font: c.bold,
    size: 12,
    color: ink(NAVY),
    align: "right",
  });
  rightY += lineHeight(12);
  if (model.periodLabel) {
    rightY += 3;
    c.text(`Period ${model.periodLabel}`, c.right, rightY, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
      align: "right",
    });
    rightY += lineHeight(BODY);
  }
  rightY += 3;
  c.text(`As of ${model.asOf}`, c.right, rightY, {
    font: c.regular,
    size: BODY,
    color: ink(MUTED),
    align: "right",
  });
  rightY += lineHeight(BODY);

  c.top = top + Math.max(logo ? LOGO_HEIGHT : 0, leftHeight, rightY - top) + 14;
}

function drawAccount(c: PdfCanvas, model: LedgerPdfModel): void {
  const top = c.top;
  const x = c.left + BOX_PADDING_X;
  const width = c.width - 2 * BOX_PADDING_X;
  let y = top + BOX_PADDING_Y;

  c.text("Account", x, y, { font: c.regular, size: SMALL, color: ink(MUTED) });
  y += lineHeight(SMALL) + 1;
  c.text(model.shopName, x, y, { font: c.bold, size: 11, color: ink(NAVY) });
  y += lineHeight(11) + 1;
  y += c.paragraph(model.owner, x, width, y, {
    font: c.regular,
    size: BODY,
    color: ink(MUTED),
  });
  if (model.addressLines.length > 0) {
    y += 2;
    y += c.paragraph(model.addressLines.join("\n"), x, width, y, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
    });
  }
  const bottom = y + BOX_PADDING_Y;

  c.hLine(c.left, c.right, top, 1, ink(RULE));
  c.hLine(c.left, c.right, bottom, 1, ink(RULE));
  c.vLine(c.left, top, bottom, 1, ink(RULE));
  c.vLine(c.right, top, bottom, 1, ink(RULE));
  c.top = bottom + 10;
}

function drawSummary(c: PdfCanvas, model: LedgerPdfModel): void {
  const top = c.top;
  const height = 2 * BOX_PADDING_Y + lineHeight(SMALL) + 2 + lineHeight(9);
  const cells = [
    ...model.summary.map((item) => ({ ...item, closing: false, weight: 1 })),
    { label: model.closingLabel, value: model.closingValue, closing: true, weight: CLOSING_WEIGHT },
  ];
  const totalWeight = cells.reduce((sum, cell) => sum + cell.weight, 0);
  const unit = c.width / totalWeight;

  let x = c.left;
  cells.forEach((cell, index) => {
    const width = cell.weight * unit;
    if (cell.closing) c.rect(x, top, width, height, ink(CLOSING_FILL));
    if (index < cells.length - 1) c.vLine(x + width, top, top + height, 1, ink(RULE));
    c.text(cell.label, x + BOX_PADDING_X, top + BOX_PADDING_Y, {
      font: c.regular,
      size: SMALL,
      color: ink(MUTED),
    });
    c.text(cell.value, x + BOX_PADDING_X, top + BOX_PADDING_Y + lineHeight(SMALL) + 2, {
      font: c.bold,
      size: 9,
      color: ink(NAVY),
    });
    x += width;
  });

  c.hLine(c.left, c.right, top, 1, ink(RULE));
  c.hLine(c.left, c.right, top + height, 1, ink(RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));
  c.top = top + height + 12;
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

function detailHeight(c: PdfCanvas, row: LedgerPdfRow, width: number): number {
  const detailLines = c.lineCount(row.detail, c.regular, BODY, width);
  const noteHeight = row.note !== "" ? lineHeight(SMALL) : 0;
  return Math.max(detailLines * lineHeight(BODY) + noteHeight, lineHeight(BODY)) + 2 * ROW_PADDING_Y;
}

function drawRowLine(c: PdfCanvas, row: LedgerPdfRow, height: number): void {
  const top = c.top;
  const geometry = tableGeometry(c);
  c.hLine(c.left, c.right, top + height, 0.5, ink(ROW_RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  const values = [row.date, row.detail, row.debit, row.credit, row.balance];
  COLUMNS.forEach((column, index) => {
    const cell = geometry[index];
    if (!cell) return;
    const value = values[index] ?? "";
    const textTop = top + ROW_PADDING_Y;
    if (column.key === "detail") {
      const used = c.paragraph(value, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, textTop, {
        font: c.regular,
        size: BODY,
        color: ink(NAVY),
      });
      if (row.note !== "") {
        c.paragraph(row.note, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, textTop + used, {
          font: c.regular,
          size: SMALL,
          color: ink(MUTED),
        });
      }
      return;
    }
    c.paragraph(value, cell.x + CELL_PADDING, cell.width - 2 * CELL_PADDING, textTop, {
      font: c.regular,
      size: BODY,
      color: ink(NAVY),
      align: column.align,
    });
  });
  c.top = top + height;
}

function drawRows(c: PdfCanvas, model: LedgerPdfModel): void {
  const detailCell = tableGeometry(c)[1];
  const detailWidth = (detailCell?.width ?? 0) - 2 * CELL_PADDING;
  c.ensure(2 * HEAD_PADDING_Y + lineHeight(BODY));
  drawTableHead(c);

  if (model.rows.length === 0) {
    const height = 28 + lineHeight(BODY);
    c.ensure(height);
    c.text("No entries yet.", c.left + c.width / 2, c.top + 14, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
      align: "center",
    });
    c.top += height;
    return;
  }

  for (const row of model.rows) {
    const height = detailHeight(c, row, detailWidth);
    c.ensure(height, () => drawTableHead(c));
    drawRowLine(c, row, height);
  }
}
