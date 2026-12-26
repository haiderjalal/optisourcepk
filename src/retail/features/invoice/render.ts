import "server-only";

import { PdfCanvas } from "@/features/shop/pdf/pdfCanvas";
import { drawRetailInvoice, type InvoiceData, type LogoImage } from "./InvoiceDocument";

/** The retail invoice as PDF bytes: an A5 page, served inline from the public invoice link. */
export async function renderRetailInvoicePdf(data: InvoiceData, logo: LogoImage | null): Promise<Buffer> {
  const canvas = await PdfCanvas.create({
    title: `Invoice ${data.order.order_no} - ${data.shop.shop_name}`,
    author: data.shop.shop_name,
  });
  const image = logo ? await canvas.embedImage(logo.data, logo.format) : null;
  drawRetailInvoice(canvas, data, image);
  return Buffer.from(await canvas.finish());
}
