import "server-only";

import { loadBrandLogo } from "@/features/shop/pdf/brandLogo";
import { PdfCanvas } from "@/features/shop/pdf/pdfCanvas";
import { drawLedger } from "./LedgerDocument";
import type { LedgerPdfModel } from "./model";

/** Render the customer ledger to PDF bytes — the same bytes download and share. */
export async function renderLedgerPdf(model: LedgerPdfModel): Promise<Buffer> {
  const canvas = await PdfCanvas.create({
    title: `Statement of account — ${model.shopName}`,
    author: model.company.name,
  });
  const logo = await canvas.embedPngDataUrl(await loadBrandLogo());
  drawLedger(canvas, model, logo);
  return Buffer.from(await canvas.finish());
}
