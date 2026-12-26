import "server-only";

import { loadBrandLogo } from "@/features/shop/pdf/brandLogo";
import { PdfCanvas } from "@/features/shop/pdf/pdfCanvas";
import { drawRxLabReport } from "./RxLabReportDocument";
import type { RxLabPdfModel } from "./model";

/** Render the RX lab report to PDF bytes — the same bytes download, print and share. */
export async function renderRxLabReportPdf(model: RxLabPdfModel): Promise<Buffer> {
  const canvas = await PdfCanvas.create({
    title: `RX lab report, ${model.period}`,
    author: model.company.name,
  });
  const logo = await canvas.embedPngDataUrl(await loadBrandLogo());
  drawRxLabReport(canvas, model, logo);
  return Buffer.from(await canvas.finish());
}
