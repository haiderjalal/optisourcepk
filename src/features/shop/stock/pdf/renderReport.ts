import "server-only";

import { loadBrandLogo } from "@/features/shop/pdf/brandLogo";
import { PdfCanvas } from "@/features/shop/pdf/pdfCanvas";
import { drawStockReport } from "./StockReportDocument";
import type { StockReportPdfModel } from "./model";

/** Render the stock report to PDF bytes — the same bytes download, print and share. */
export async function renderStockReportPdf(model: StockReportPdfModel): Promise<Buffer> {
  const canvas = await PdfCanvas.create({
    title: `Stock report, ${model.period}`,
    author: model.company.name,
  });
  const logo = await canvas.embedPngDataUrl(await loadBrandLogo());
  drawStockReport(canvas, model, logo);
  return Buffer.from(await canvas.finish());
}
