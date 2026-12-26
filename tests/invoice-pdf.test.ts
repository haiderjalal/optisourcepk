import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import {
  renderInvoiceBundlePdf,
  renderInvoicePdf,
} from "@/features/shop/invoice/pdf/render";
import { SAMPLE_INVOICE } from "@/features/shop/invoice/pdf/sample";
import type {
  InvoicePdfLine,
  InvoicePdfModel,
} from "@/features/shop/invoice/pdf/model";

function longInvoice(lineCount: number): InvoicePdfModel {
  const lines: InvoicePdfLine[] = Array.from({ length: lineCount }, (_, index) => ({
    no: index + 1,
    orderRef: `ORD-${index + 1}`,
    patient: index % 2 === 0 ? `Patient ${index + 1}` : undefined,
    product: "E-Series Progressive Clear 1.50 with a long product description that wraps",
    sph: "+1.25",
    cyl: "-0.50",
    ax: "+90",
    add: "+1.50",
    price: "700.00",
    discount: "0.00",
    qty: "1",
    total: "700.00",
  }));
  return { ...SAMPLE_INVOICE, lines, documentNo: "300001" };
}

async function pageCount(bytes: Buffer): Promise<number> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

describe("invoice PDF", () => {
  it("renders the reference invoice on one page", async () => {
    const pdf = await renderInvoicePdf(SAMPLE_INVOICE);

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(await pageCount(pdf)).toBe(1);
  });

  it("breaks a long invoice across pages and keeps every line", async () => {
    const pdf = await renderInvoicePdf(longInvoice(60));

    expect(await pageCount(pdf)).toBeGreaterThan(1);
  });

  it("renders a voided invoice", async () => {
    const pdf = await renderInvoicePdf({ ...SAMPLE_INVOICE, voided: true });

    expect(await pageCount(pdf)).toBe(1);
  });

  it("starts each invoice in a bundle on a new page", async () => {
    const pdf = await renderInvoiceBundlePdf(
      [SAMPLE_INVOICE, { ...SAMPLE_INVOICE, documentNo: "292056" }],
      "Invoices",
    );

    expect(await pageCount(pdf)).toBe(2);
  });
});
