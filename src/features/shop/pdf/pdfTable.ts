import "server-only";

import { type Align, type Ink, type PdfCanvas, ink, lineHeight } from "./pdfCanvas";
import { MUTED, NAVY, RULE } from "./theme";

/**
 * A ruled table on a `PdfCanvas`: a header row, body rows that never split
 * across pages, and an optional totals row.
 *
 * Column widths are percentages of the printable width, so a table reads the
 * same every time it is printed. Each header repeats when the table breaks
 * onto a new page.
 */

const CELL_PADDING = 3;
const HEAD_PADDING_Y = 3;
const ROW_PADDING_Y = 2.5;
const TOTAL_PADDING_Y = 3;
const SUB_SIZE = 7;
const ROW_RULE = "#d9e0ea";
const HEAD_FILL = "#eef2f7";
const TOTAL_FILL = "#f7f9fc";

export interface TableColumn {
  label: string;
  /** Share of the printable width, in percent. The shares of one table sum to 100. */
  share: number;
  align: Align;
}

/** One body cell: a main line, and an optional smaller line under it. */
export interface TableCell {
  main: string;
  sub?: string;
  color: Ink;
}

export interface TableStyle {
  size: number;
  /** Colour of the header and the totals row. */
  emphasis?: Ink;
}

interface Span {
  x: number;
  width: number;
}

function spansOf(c: PdfCanvas, columns: TableColumn[]): Span[] {
  const unit = c.width / 100;
  let x = c.left;
  return columns.map((column) => {
    const span = { x, width: column.share * unit };
    x += span.width;
    return span;
  });
}

function drawRules(c: PdfCanvas, top: number, height: number, bottom: Ink): void {
  c.hLine(c.left, c.right, top + height, 1, bottom);
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));
}

/**
 * The height the header row takes: its tallest label, wrapped to its column,
 * plus padding. A long label such as "Supplier invoice" takes two lines.
 */
export function tableHeadHeight(
  c: PdfCanvas,
  columns: TableColumn[],
  style: TableStyle,
): number {
  const spans = spansOf(c, columns);
  const tallest = columns.reduce((max, column, index) => {
    const span = spans[index];
    if (!span) return max;
    const lines = c.lineCount(column.label, c.bold, style.size, span.width - 2 * CELL_PADDING);
    return Math.max(max, lines);
  }, 1);
  return 2 * HEAD_PADDING_Y + tallest * lineHeight(style.size);
}

/** Draw the header row at the canvas cursor and advance past it. */
export function drawTableHead(
  c: PdfCanvas,
  columns: TableColumn[],
  style: TableStyle,
): void {
  const top = c.top;
  const height = tableHeadHeight(c, columns, style);
  c.rect(c.left, top, c.width, height, ink(HEAD_FILL));
  drawRules(c, top, height, ink(RULE));
  const spans = spansOf(c, columns);
  columns.forEach((column, index) => {
    const span = spans[index];
    if (!span) return;
    c.paragraph(column.label, span.x + CELL_PADDING, span.width - 2 * CELL_PADDING, top + HEAD_PADDING_Y, {
      font: c.bold,
      size: style.size,
      color: style.emphasis ?? ink(NAVY),
      align: column.align,
    });
  });
  c.top = top + height;
}

/** The height one body row takes: its tallest cell, plus padding. */
export function tableRowHeight(
  c: PdfCanvas,
  columns: TableColumn[],
  cells: TableCell[],
  style: TableStyle,
): number {
  const spans = spansOf(c, columns);
  const tallest = cells.reduce((max, cell, index) => {
    const span = spans[index];
    if (!span) return max;
    const lines = c.lineCount(cell.main, c.regular, style.size, span.width - 2 * CELL_PADDING);
    const subHeight = cell.sub ? lineHeight(SUB_SIZE) : 0;
    return Math.max(max, lines * lineHeight(style.size) + subHeight);
  }, lineHeight(style.size));
  return tallest + 2 * ROW_PADDING_Y;
}

/**
 * Draw one body row, starting a new page first when it does not fit. A row is
 * never split; `repeatHead` runs on the new page so the header comes with it.
 */
export function drawTableRow(
  c: PdfCanvas,
  columns: TableColumn[],
  cells: TableCell[],
  style: TableStyle,
  repeatHead: () => void,
): void {
  const height = tableRowHeight(c, columns, cells, style);
  c.ensure(height, repeatHead);
  const top = c.top;
  c.hLine(c.left, c.right, top + height, 0.5, ink(ROW_RULE));
  c.vLine(c.left, top, top + height, 1, ink(RULE));
  c.vLine(c.right, top, top + height, 1, ink(RULE));

  const spans = spansOf(c, columns);
  cells.forEach((cell, index) => {
    const span = spans[index];
    const column = columns[index];
    if (!span || !column) return;
    const x = span.x + CELL_PADDING;
    const width = span.width - 2 * CELL_PADDING;
    const used = c.paragraph(cell.main, x, width, top + ROW_PADDING_Y, {
      font: c.regular,
      size: style.size,
      color: cell.color,
      align: column.align,
    });
    if (cell.sub) {
      c.paragraph(cell.sub, x, width, top + ROW_PADDING_Y + used, {
        font: c.regular,
        size: SUB_SIZE,
        color: ink(MUTED),
        align: column.align,
      });
    }
  });
  c.top = top + height;
}

/** The totals row under a table. Blank values leave their cell empty. */
export function drawTableTotal(
  c: PdfCanvas,
  columns: TableColumn[],
  values: string[],
  style: TableStyle,
): void {
  const height = 2 * TOTAL_PADDING_Y + lineHeight(style.size);
  c.ensure(height);
  const top = c.top;
  c.rect(c.left, top, c.width, height, ink(TOTAL_FILL));
  drawRules(c, top, height, ink(RULE));
  const spans = spansOf(c, columns);
  columns.forEach((column, index) => {
    const span = spans[index];
    const value = values[index] ?? "";
    if (!span || !value) return;
    c.paragraph(value, span.x + CELL_PADDING, span.width - 2 * CELL_PADDING, top + TOTAL_PADDING_Y, {
      font: c.bold,
      size: style.size,
      color: style.emphasis ?? ink(NAVY),
      align: column.align,
    });
  });
  c.top = top + height;
}
