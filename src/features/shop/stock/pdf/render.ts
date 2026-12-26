import "server-only";

import { PdfCanvas } from "@/features/shop/pdf/pdfCanvas";
import { drawStockSheets, type StockSheetPdfModel } from "./StockSheetDocument";

export type { StockSheetPdfModel } from "./StockSheetDocument";

/** Render a stock sheet to PDF bytes — the same bytes print and share. */
export async function renderStockSheetPdf(model: StockSheetPdfModel): Promise<Buffer> {
  const canvas = await PdfCanvas.create({
    title: `Stock — ${model.productName}`,
    author: model.companyName,
  });
  drawStockSheets(canvas, model);
  return Buffer.from(await canvas.finish());
}

/** `OptiSource-Stock-HOYA-HI-1-60.pdf` — safe on every filesystem. */
export function stockSheetFileName(productName: string): string {
  const slug = productName
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `OptiSource-Stock-${slug || "sheet"}.pdf`;
}
