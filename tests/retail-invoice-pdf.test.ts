import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import type { InvoiceData } from "@/retail/features/invoice/InvoiceDocument";
import { renderRetailInvoicePdf } from "@/retail/features/invoice/render";

const EYE = { sph: -1.25, cyl: -0.5, axis: 90, add: null, prism: null, pd: 62, hd: null };

function invoice(overrides: Partial<InvoiceData> & { itemCount?: number } = {}): InvoiceData {
  const { itemCount = 2, ...rest } = overrides;
  const items = Array.from({ length: itemCount }, (_, index) => ({
    description: `Progressive lens ${index + 1} with a coating that wraps onto a second line`,
    qty: 1,
    price: 4500,
  }));
  return {
    shop: {
      shop_name: "Vision Optics",
      tagline: "Eyecare for the whole family",
      phone: "0300 1234567",
      email: "hello@example.com",
      address: "Main Boulevard, Lahore",
      logo_url: null,
      brand_color: "#0a6cff",
      currency: "PKR",
      invoice_note: "Goods once sold are not returnable.",
    },
    order: {
      order_no: 1042,
      order_date: "2026-12-20",
      delivery_date: "2026-12-27",
      status: "confirmed",
      rx: { r: EYE, l: EYE },
      rx_source: "own",
      prescribed_by: "Dr. Ali",
      checked_by: null,
      subtotal: 9000,
      discount: 500,
      total: 8500,
      remarks: "Call before delivery.",
    },
    customer: { name: "Sara Khan", phone: "0321 7654321", address: "Gulberg III, Lahore" },
    items,
    paid: 3000,
    ...rest,
  };
}

async function pageSizes(bytes: Buffer): Promise<{ width: number; height: number }[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => ({ width: page.getWidth(), height: page.getHeight() }));
}

describe("retail invoice PDF", () => {
  it("renders a short invoice on one A5 page, with a logo", async () => {
    const logo = {
      data: readFileSync(path.join(process.cwd(), "public", "brand", "logo.png")),
      format: "png" as const,
    };
    const pdf = await renderRetailInvoicePdf(invoice(), logo);
    const sizes = await pageSizes(pdf);

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(sizes).toHaveLength(1);
    expect(sizes[0]?.width).toBeCloseTo(419.53, 1);
    expect(sizes[0]?.height).toBeCloseTo(595.28, 1);
  });

  it("renders a fully paid invoice without a prescription", async () => {
    const pdf = await renderRetailInvoicePdf(
      invoice({ paid: 99999, order: { ...invoice().order, rx: null } }),
      null,
    );

    expect(await pageSizes(pdf)).toHaveLength(1);
  });

  it("breaks a long invoice across A5 pages", async () => {
    const pdf = await renderRetailInvoicePdf(invoice({ itemCount: 60 }), null);
    const sizes = await pageSizes(pdf);

    expect(sizes.length).toBeGreaterThan(1);
    for (const size of sizes) expect(size.width).toBeCloseTo(419.53, 1);
  });

  it("writes a sample for a visual check", async () => {
    const out = process.env.RETAIL_OUT;
    if (!out) return;
    writeFileSync(out, await renderRetailInvoicePdf(invoice(), null));
  });
});
