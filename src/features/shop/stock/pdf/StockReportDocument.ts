import type { PDFImage } from "pdf-lib";

import { type PdfCanvas, ink, lineHeight } from "@/features/shop/pdf/pdfCanvas";
import {
  drawTableHead,
  drawTableRow,
  drawTableTotal,
  tableHeadHeight,
  type TableColumn,
  type TableStyle,
} from "@/features/shop/pdf/pdfTable";
import { MUTED, NAVY } from "@/features/shop/pdf/theme";

import type { StockPdfSection, StockReportPdfModel } from "./model";

/**
 * The stock report as a PDF, drawn onto a `PdfCanvas`: purchases from
 * suppliers, the daily stock register, and the invoices that sold from it, one
 * table each. Shelf items billed with RX orders get their own table after the
 * stock order sales.
 */

const BODY = 7.5;
const SMALL = 7;
const TITLE_SIZE = 9;
const LOGO_WIDTH = 40;
const LOGO_HEIGHT = 26;
const LOGO_GAP = 10;
const RIGHT_BLOCK_WIDTH = 230;
const SECTION_GAP = 12;
const EMPTY_HEIGHT = 20;
const FLAG_AMBER = "#b45309";

const PURCHASE_COLUMNS: TableColumn[] = [
  { label: "Date", share: 11, align: "left" },
  { label: "Supplier invoice", share: 11, align: "left" },
  { label: "Product", share: 26, align: "left" },
  { label: "Qty", share: 6, align: "right" },
  { label: "Purchaser (supplier)", share: 18, align: "left" },
  { label: "Purchase price", share: 14, align: "right" },
  { label: "Sale price", share: 14, align: "right" },
];

const REGISTER_COLUMNS: TableColumn[] = [
  { label: "Date", share: 11, align: "left" },
  { label: "Item", share: 27, align: "left" },
  { label: "Unit", share: 6, align: "left" },
  { label: "Opening", share: 9, align: "right" },
  { label: "Received", share: 10, align: "right" },
  { label: "Sold", share: 10, align: "right" },
  { label: "Closing", share: 9, align: "right" },
  { label: "Note", share: 18, align: "left" },
];

const SALES_COLUMNS: TableColumn[] = [
  { label: "Date", share: 9, align: "left" },
  { label: "Invoice no", share: 8, align: "left" },
  { label: "Product", share: 19, align: "left" },
  { label: "Qty", share: 5, align: "right" },
  { label: "Purchaser name", share: 15, align: "left" },
  { label: "Shop name", share: 15, align: "left" },
  { label: "Channel", share: 7, align: "left" },
  { label: "Purchase price", share: 11, align: "right" },
  { label: "Sale price", share: 11, align: "right" },
];

const TABLE_STYLE: TableStyle = { size: BODY };

export function drawStockReport(
  c: PdfCanvas,
  model: StockReportPdfModel,
  logo: PDFImage | null,
): void {
  c.setFooter(`${model.company.name} · ${model.company.phone}`);
  c.addPage();

  drawHeader(c, model, logo);
  drawSection(c, model.purchases, PURCHASE_COLUMNS);
  drawSection(c, model.register, REGISTER_COLUMNS);
  drawSection(c, model.sales, SALES_COLUMNS);
  if (model.rxSales.rows.length > 0) drawSection(c, model.rxSales, SALES_COLUMNS);

  for (const note of model.notes) {
    c.ensure(lineHeight(SMALL) + 4);
    c.top += 4;
    c.top += c.paragraph(note, c.left, c.width, c.top, {
      font: c.regular,
      size: SMALL,
      color: ink(MUTED),
    });
  }
}

function drawHeader(c: PdfCanvas, model: StockReportPdfModel, logo: PDFImage | null): void {
  const top = c.top;
  const offset = logo ? LOGO_WIDTH + LOGO_GAP : 0;
  if (logo) c.image(logo, c.left, top, LOGO_WIDTH, LOGO_HEIGHT);

  const textX = c.left + offset;
  const textWidth = c.width - offset - RIGHT_BLOCK_WIDTH;
  let y = top;
  c.text(model.company.name, textX, y, { font: c.bold, size: 10, color: ink(NAVY) });
  y += lineHeight(10) + 2;
  for (const line of [model.company.address, model.company.phone]) {
    y += c.paragraph(line, textX, textWidth, y, { font: c.regular, size: BODY, color: ink(MUTED) });
  }

  c.text("STOCK REPORT", c.right, top, {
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

function drawSection(
  c: PdfCanvas,
  section: StockPdfSection,
  columns: TableColumn[],
): void {
  c.ensure(lineHeight(TITLE_SIZE) + 4 + tableHeadHeight(c, columns, TABLE_STYLE));
  c.text(section.title, c.left, c.top, { font: c.bold, size: TITLE_SIZE, color: ink(NAVY) });
  c.top += lineHeight(TITLE_SIZE) + 4;

  const repeatHead = (): void => drawTableHead(c, columns, TABLE_STYLE);
  drawTableHead(c, columns, TABLE_STYLE);

  if (section.rows.length === 0) {
    c.ensure(EMPTY_HEIGHT);
    c.text("No entries in this range.", c.left + c.width / 2, c.top + 8, {
      font: c.regular,
      size: BODY,
      color: ink(MUTED),
      align: "center",
    });
    c.top += EMPTY_HEIGHT;
  }

  const last = columns.length - 1;
  for (const row of section.rows) {
    const cells = columns.map((_, index) => ({
      main: row.cells[index] ?? "",
      color: row.flagged && index === last ? ink(FLAG_AMBER) : ink(NAVY),
    }));
    drawTableRow(c, columns, cells, TABLE_STYLE, repeatHead);
  }

  if (section.rows.length > 0) {
    drawTableTotal(c, columns, section.total, TABLE_STYLE);
  }
  c.top += SECTION_GAP;
}
