import { writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { PDF_COMPANY } from "@/features/shop/pdf/company";
import type { RxLabPdfModel, RxLabPdfRow } from "@/features/shop/rx/pdf/model";
import { renderRxLabReportPdf } from "@/features/shop/rx/pdf/render";

function row(index: number): RxLabPdfRow {
  return {
    key: `rx-${index}`,
    rxNo: `RX-${String(index).padStart(4, "0")}`,
    date: "21-Oct-2026",
    labOrderNo: `LAB-${index}`,
    lab: "Vision Lab",
    patient: "Imran Shah with a long patient name that wraps in the cell",
    shop: "DEVARTSON OPTICS",
    voided: index % 5 === 0,
    lenses: "2",
    purchase: index % 3 === 0 ? "—" : "1,000.00",
    purchaseMissing: index % 3 === 0,
    sale: "1,500.00",
  };
}

function model(rows: RxLabPdfRow[]): RxLabPdfModel {
  return {
    company: PDF_COMPANY,
    period: "01-Oct-2026 – 26-Dec-2026",
    rows,
    totals: { label: "Total", lenses: "2", purchase: "1,000.00", sale: "1,500.00" },
    notes: ["Purchase amounts marked — were not recorded on the order."],
  } as unknown as RxLabPdfModel;
}

async function pageCount(bytes: Buffer): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

describe("RX lab report PDF", () => {
  it("renders a short report on one page", async () => {
    const pdf = await renderRxLabReportPdf(model([row(1), row(2), row(5)]));

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(await pageCount(pdf)).toBe(1);
  });

  it("renders a report with no orders", async () => {
    expect(await pageCount(await renderRxLabReportPdf(model([])))).toBe(1);
  });

  it("breaks a long report across pages", async () => {
    const rows = Array.from({ length: 120 }, (_, index) => row(index + 1));
    expect(await pageCount(await renderRxLabReportPdf(model(rows)))).toBeGreaterThan(1);
  });

  it("writes a sample for a visual check", async () => {
    const out = process.env.RX_OUT;
    if (!out) return;
    writeFileSync(out, await renderRxLabReportPdf(model([1, 2, 3, 4, 5, 6].map(row))));
  });
});
