import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { PDF_COMPANY } from "@/features/shop/pdf/company";
import { cellKey, type StockSheet } from "@/features/shop/stock/sheet";
import type { StockPdfRow, StockPdfSection, StockReportPdfModel } from "@/features/shop/stock/pdf/model";
import { renderStockReportPdf } from "@/features/shop/stock/pdf/renderReport";
import { renderStockSheetPdf, type StockSheetPdfModel } from "@/features/shop/stock/pdf/render";

function sheetOf(sphs: number[], cols: number[], title: string | null = null): StockSheet {
  const cells: StockSheet["cells"] = {};
  for (const sph of sphs) {
    for (const col of cols) cells[cellKey(sph, col)] = { qty: 1, low: false };
  }
  return { title, sphs, colAxis: "cyl", cols, cells, mixed: false };
}

function sheetModel(sheets: StockSheet[]): StockSheetPdfModel {
  return {
    companyName: PDF_COMPANY.name,
    addressLine: "Islamabad",
    productName: "HOYA HI 1.60",
    printedAt: "26 Dec 2026",
    unit: "pcs",
    sheets,
    layout: "sph-down",
  };
}

async function pages(bytes: Buffer): Promise<{ count: number; first: { width: number; height: number } }> {
  const doc = await PDFDocument.load(bytes);
  const pageList = doc.getPages();
  const first = pageList[0];
  return {
    count: pageList.length,
    first: { width: first?.getWidth() ?? 0, height: first?.getHeight() ?? 0 },
  };
}

function row(index: number, flagged = false): StockPdfRow {
  return { key: `r${index}`, cells: [`2026-12-${String((index % 28) + 1).padStart(2, "0")}`, `Item ${index}`, "pcs", "1", "0", "1", "1", "note"], flagged };
}

function section(title: string, count: number): StockPdfSection {
  const rows = Array.from({ length: count }, (_, i) => row(i + 1));
  return { title, rows, total: ["", "", "", "", "", "", "", ""] };
}

function reportModel(counts: [number, number, number, number]): StockReportPdfModel {
  return {
    company: PDF_COMPANY,
    period: "01 Oct 2026 to 26 Dec 2026",
    purchases: section("Purchases", counts[0]),
    register: section("Daily stock register", counts[1]),
    sales: section("Sales on stock orders", counts[2]),
    rxSales: section("Sales on RX orders", counts[3]),
    notes: ["Sale prices missing are shown in amber."],
  };
}

describe("stock sheet PDF", () => {
  it("draws a narrow sheet on one portrait page", async () => {
    const result = await pages(await renderStockSheetPdf(sheetModel([sheetOf([1, 2], [1, 2])])));

    expect(result.count).toBe(1);
    expect(result.first.height).toBeGreaterThan(result.first.width);
  });

  it("draws a wide sheet landscape", async () => {
    const cols = Array.from({ length: 12 }, (_, i) => i + 1);
    const result = await pages(await renderStockSheetPdf(sheetModel([sheetOf([1, 2], cols)])));

    expect(result.first.width).toBeGreaterThan(result.first.height);
  });

  it("breaks a long sheet across pages", async () => {
    const sphs = Array.from({ length: 120 }, (_, i) => i + 1);
    const result = await pages(await renderStockSheetPdf(sheetModel([sheetOf(sphs, [1, 2, 3])])));

    expect(result.count).toBeGreaterThan(1);
  });

  it("starts each sheet on its own page", async () => {
    const result = await pages(
      await renderStockSheetPdf(sheetModel([sheetOf([1], [1], "Right"), sheetOf([1], [1], "Left")])),
    );

    expect(result.count).toBe(2);
  });
});

describe("stock report PDF", () => {
  it("renders a short report on one page", async () => {
    const result = await pages(await renderStockReportPdf(reportModel([2, 2, 2, 0])));

    expect(result.count).toBe(1);
  });

  it("renders sections with no entries", async () => {
    const result = await pages(await renderStockReportPdf(reportModel([0, 0, 0, 0])));

    expect(result.count).toBe(1);
  });

  it("breaks a long report across pages", async () => {
    const result = await pages(await renderStockReportPdf(reportModel([150, 0, 0, 0])));

    expect(result.count).toBeGreaterThan(1);
  });
});
