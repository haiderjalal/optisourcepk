import "server-only";

import { loadBrandLogo } from "@/features/shop/pdf/brandLogo";
import { PdfCanvas } from "@/features/shop/pdf/pdfCanvas";
import { PDF_COMPANY } from "@/features/shop/pdf/company";
import { drawInvoice } from "./InvoiceDocument";
import type { InvoicePdfModel } from "./model";

/**
 * Render invoices to PDF buffers.
 *
 * A Buffer rather than a stream or a print dialog, because the same bytes have
 * to serve the download response today and a WhatsApp document upload later.
 */

export async function renderInvoicePdf(model: InvoicePdfModel): Promise<Buffer> {
  return renderInvoices([model], `${model.title} ${model.documentNo}`);
}

/** Several invoices in one file, in the order given, each on its own page(s). */
export async function renderInvoiceBundlePdf(
  models: InvoicePdfModel[],
  title: string,
): Promise<Buffer> {
  return renderInvoices(models, title);
}

async function renderInvoices(
  models: InvoicePdfModel[],
  title: string,
): Promise<Buffer> {
  const canvas = await PdfCanvas.create({
    title,
    author: PDF_COMPANY.name,
  });
  const logo = await canvas.embedPngDataUrl(await loadBrandLogo());
  for (const model of models) {
    drawInvoice(canvas, model, logo);
  }
  return Buffer.from(await canvas.finish());
}

/** `OptiSource-Invoice-1042.pdf` — safe on every filesystem. */
export function invoiceFileName(invoiceNo: string): string {
  return `OptiSource-Invoice-${invoiceNo.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
}
