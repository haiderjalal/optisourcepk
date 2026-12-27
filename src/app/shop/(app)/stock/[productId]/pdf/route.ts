import { requireUser } from "@/server/shop/dal";
import { getProductStock } from "@/services/shop/stock.service";
import { CONTACT, SITE } from "@/lib/site";
import { formatDateTime } from "@/lib/format";
import {
  renderStockSheetPdf,
  stockSheetFileName,
} from "@/features/shop/stock/pdf/render";
import { rateLimitedResponse } from "@/lib/rateLimit";
import { PDF_RATE_LIMIT } from "@/features/shop/pdf/pdfRateLimit";

/**
 * GET /shop/stock/[productId]/pdf — one lens product's stock sheet as a PDF.
 *
 * `?download` forces a save dialog; without it the browser previews inline.
 * `?layout=sph-across` draws SPH across the top instead of down the side.
 * `requireUser()` re-checks the session because a proxy matcher is not a
 * guarantee.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/shop/stock/[productId]/pdf">,
): Promise<Response> {
  const session = await requireUser();
  const limited = rateLimitedResponse(`shop-pdf:${session.user.id}`, PDF_RATE_LIMIT);
  if (limited) return limited;

  const { productId } = await params;
  const stock = await getProductStock(productId);

  if (!stock || stock.sheets.length === 0) {
    return new Response("Not found", { status: 404 });
  }

  const url = new URL(request.url);
  // Print and share follow the layout on screen; the printed list is the default.
  const layout =
    url.searchParams.get("layout") === "sph-across" ? "sph-across" : "sph-down";

  const pdf = await renderStockSheetPdf({
    companyName: SITE.name,
    addressLine: `${CONTACT.address.line1}, ${CONTACT.address.city}.`,
    productName: stock.name,
    printedAt: formatDateTime(new Date().toISOString()),
    unit: stock.unit,
    sheets: stock.sheets,
    layout,
  });

  const download = url.searchParams.has("download");
  const disposition = download ? "attachment" : "inline";

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${stockSheetFileName(stock.name)}"`,
      // Stock changes with every sale; never serve a stale sheet.
      "Cache-Control": "private, no-store",
    },
  });
}
