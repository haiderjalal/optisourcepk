import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { PDF_COMPANY } from "@/features/shop/pdf/company";
import type { LedgerPdfModel, LedgerPdfRow } from "@/features/shop/ledger/pdf/model";
import { renderLedgerPdf } from "@/features/shop/ledger/pdf/render";

function row(index: number): LedgerPdfRow {
  return {
    key: `row-${index}`,
    date: "01/09/2026",
    detail: `Lens order ${index} with a detail line long enough to wrap onto a second line in the table`,
    note: index % 4 === 0 ? "Paid by cash" : "",
    debit: "1,000.00",
    credit: "0.00",
    balance: "1,000.00",
  };
}

function model(rows: LedgerPdfRow[]): LedgerPdfModel {
  return {
    company: PDF_COMPANY,
    shopName: "DEVARTSON OPTICS",
    owner: "Imran Shah",
    addressLines: ["Jinnah Super Market, F-7", "Islamabad"],
    asOf: "26/12/2026",
    periodLabel: "01/09/2026 – 26/12/2026",
    summary: [
      { label: "Brought forward", value: "0.00" },
      { label: "Debits", value: "1,000.00" },
    ],
    closingLabel: "Closing balance",
    closingValue: "1,000.00",
    rows,
  };
}

async function pageCount(bytes: Buffer): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

describe("ledger PDF", () => {
  it("renders a short statement on one page", async () => {
    const pdf = await renderLedgerPdf(model([row(1), row(2)]));

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(await pageCount(pdf)).toBe(1);
  });

  it("renders a statement with no entries", async () => {
    const pdf = await renderLedgerPdf(model([]));

    expect(await pageCount(pdf)).toBe(1);
  });

  it("breaks a long statement across pages", async () => {
    const rows = Array.from({ length: 120 }, (_, index) => row(index + 1));
    const pdf = await renderLedgerPdf(model(rows));

    expect(await pageCount(pdf)).toBeGreaterThan(1);
  });
});
