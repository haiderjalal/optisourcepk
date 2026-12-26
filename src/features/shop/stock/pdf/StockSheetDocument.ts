import { type Align, type PdfCanvas, ink, lineHeight } from "@/features/shop/pdf/pdfCanvas";
import type { StockSheet } from "@/services/shop/stock.service";

import { type OrientedSheet, orientSheet, type SheetLayout } from "../orientation";

/**
 * The "Lens Stock Detail List" as it is printed in the shop: company header,
 * product name, then SPH down the side, CYL across the top, every cell ruled,
 * and a total under each column.
 *
 * Plain black rules, no colour: it goes to a black-and-white printer as often
 * as it goes to WhatsApp. The header row repeats on every page, so a long
 * range still reads when it runs onto a second sheet.
 */

export interface StockSheetPdfModel {
  companyName: string;
  addressLine: string;
  productName: string;
  printedAt: string;
  unit: string;
  sheets: StockSheet[];
  layout: SheetLayout;
}

const BODY = 8;
const PRINTED_AT_SIZE = 7;
const COMPANY_SIZE = 16;
const ADDRESS_SIZE = 11;
const TITLE_SIZE = 12;
const PRODUCT_SIZE = 11;
const INK = "#111111";
const CELL_PADDING_X = 3;
const CELL_PADDING_Y = 2.5;
const RULE_WIDTH = 0.75;
/** Sheets wider than this many columns are drawn landscape. */
const LANDSCAPE_ABOVE_COLUMNS = 10;
/** Past this many columns the row-label column narrows to make room. */
const NARROW_LABEL_ABOVE_COLUMNS = 12;
const WIDE_LABEL_SHARE = 12;
const NARROW_LABEL_SHARE = 9;
const RULE = ink(INK);

interface GridCell {
  text: string;
  align: Align;
  bold: boolean;
}

interface Span {
  x: number;
  width: number;
}

/** One ruled sheet per page run, one page run per sheet. */
export function drawStockSheets(c: PdfCanvas, model: StockSheetPdfModel): void {
  for (const sheet of model.sheets) {
    drawSheet(c, model, sheet);
  }
}

function drawSheet(c: PdfCanvas, model: StockSheetPdfModel, sheet: StockSheet): void {
  const view = orientSheet(sheet, model.layout);
  const columnCount = view.across.length;
  const grandTotal = view.across.reduce<number>(
    (sum, across) => sum + columnTotal(view, across),
    0,
  );

  c.setFooter(
    `Total on hand${sheet.title ? ` (${sheet.title})` : ""}: ${grandTotal} ${model.unit}`,
  );
  c.addPage({ orientation: columnCount > LANDSCAPE_ABOVE_COLUMNS ? "landscape" : "portrait" });

  drawSheetHeader(c, model, sheet.title);
  drawGrid(c, view, gridSpans(c, columnCount));
}

function columnTotal(view: OrientedSheet, across: number | null): number {
  return view.down.reduce<number>(
    (sum, down) => sum + (view.cell(down, across)?.qty ?? 0),
    0,
  );
}

/** Column positions across the page. The first column holds the row labels. */
function gridSpans(c: PdfCanvas, columnCount: number): Span[] {
  const labelShare =
    columnCount > NARROW_LABEL_ABOVE_COLUMNS ? NARROW_LABEL_SHARE : WIDE_LABEL_SHARE;
  const columnShare = (100 - labelShare) / columnCount;
  const unit = c.width / 100;

  let x = c.left;
  const spans: Span[] = [{ x, width: labelShare * unit }];
  x += labelShare * unit;
  for (let i = 0; i < columnCount; i += 1) {
    spans.push({ x, width: columnShare * unit });
    x += columnShare * unit;
  }
  return spans;
}

function drawSheetHeader(c: PdfCanvas, model: StockSheetPdfModel, sheetTitle: string | null): void {
  const centred = (value: string, size: number, bold: boolean): void => {
    c.text(value, c.left + c.width / 2, c.top, {
      font: bold ? c.bold : c.regular,
      size,
      color: ink(INK),
      align: "center",
    });
  };

  c.text(model.printedAt, c.left, c.top, {
    font: c.regular,
    size: PRINTED_AT_SIZE,
    color: ink(INK),
  });
  c.top += lineHeight(PRINTED_AT_SIZE) + 4;

  centred(model.companyName, COMPANY_SIZE, true);
  c.top += lineHeight(COMPANY_SIZE) + 2;

  centred(model.addressLine, ADDRESS_SIZE, true);
  c.top += lineHeight(ADDRESS_SIZE) + 6;

  centred("Lens Stock Detail List", TITLE_SIZE, true);
  c.top += lineHeight(TITLE_SIZE) + 3;

  const product = `Product Name : ${model.productName}${sheetTitle ? ` — ${sheetTitle}` : ""}`;
  centred(product, PRODUCT_SIZE, true);
  c.top += lineHeight(PRODUCT_SIZE) + 8;
}

function drawGrid(c: PdfCanvas, view: OrientedSheet, spans: Span[]): void {
  const headCells: GridCell[] = [
    { text: view.corner, align: "center", bold: true },
    ...view.across.map((across) => ({
      text: view.acrossLabel(across),
      align: "center" as const,
      bold: true,
    })),
  ];
  const repeatHead = (): void => drawRow(c, spans, headCells, { topRule: true });

  repeatHead();

  for (const down of view.down) {
    const cells: GridCell[] = [
      { text: view.downLabel(down), align: "center", bold: true },
      ...view.across.map((across) => ({
        text: String(view.cell(down, across)?.qty ?? 0),
        align: "left" as const,
        bold: false,
      })),
    ];
    drawRow(c, spans, cells, { onNewPage: repeatHead });
  }

  const totalCells: GridCell[] = [
    { text: "Total", align: "left", bold: true },
    ...view.across.map((across) => ({
      text: String(columnTotal(view, across)),
      align: "left" as const,
      bold: true,
    })),
  ];
  drawRow(c, spans, totalCells, { onNewPage: repeatHead });
}

interface RowOptions {
  /** Rule along the top edge, drawn on the header row only. */
  topRule?: boolean;
  /** Run after a page break, so the header row starts the new page. */
  onNewPage?: () => void;
}

/** One ruled row: a rule under it, a rule at every column edge, and its text. */
function drawRow(c: PdfCanvas, spans: Span[], cells: GridCell[], options: RowOptions): void {
  const height = rowHeight(c, spans, cells);
  c.ensure(height, options.onNewPage);
  const top = c.top;
  const bottom = top + height;

  c.hLine(c.left, c.right, bottom, RULE_WIDTH, RULE);
  if (options.topRule) c.hLine(c.left, c.right, top, RULE_WIDTH, RULE);
  for (const span of spans) {
    c.vLine(span.x, top, bottom, RULE_WIDTH, RULE);
  }
  const last = spans[spans.length - 1];
  if (last) c.vLine(last.x + last.width, top, bottom, RULE_WIDTH, RULE);

  cells.forEach((cell, index) => {
    const span = spans[index];
    if (!span) return;
    c.paragraph(cell.text, span.x + CELL_PADDING_X, span.width - 2 * CELL_PADDING_X, top + CELL_PADDING_Y, {
      font: cell.bold ? c.bold : c.regular,
      size: BODY,
      color: ink(INK),
      align: cell.align,
    });
  });
  c.top = bottom;
}

/** A row is as tall as its tallest cell, so a long label wraps and never overflows. */
function rowHeight(c: PdfCanvas, spans: Span[], cells: GridCell[]): number {
  const tallest = cells.reduce((max, cell, index) => {
    const span = spans[index];
    if (!span) return max;
    const lines = c.lineCount(cell.text, c.regular, BODY, span.width - 2 * CELL_PADDING_X);
    return Math.max(max, lines);
  }, 1);
  return tallest * lineHeight(BODY) + 2 * CELL_PADDING_Y;
}
