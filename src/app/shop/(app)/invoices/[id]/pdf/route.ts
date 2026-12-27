import { logger } from "@/lib/logger";
import { requireUser } from "@/server/shop/dal";
import { getOrder } from "@/services/shop/invoice.service";
import { listReturns } from "@/services/shop/return.service";
import { summariseReturns } from "@/features/shop/returns/summary";
import { buildInvoicePdfModel } from "@/features/shop/invoice/pdf/model";
import {
  invoiceFileName,
  renderInvoicePdf,
} from "@/features/shop/invoice/pdf/render";
import { pdfResponse, wantsDownload } from "@/features/shop/pdf/pdfResponse";
import { rateLimitedResponse } from "@/lib/rateLimit";
import { PDF_RATE_LIMIT } from "@/features/shop/pdf/pdfRateLimit";

/**
 * GET /shop/invoices/[id]/pdf — the invoice as a PDF.
 *
 * `?download` forces a save dialog; without it the browser previews inline.
 * `?balance=0` leaves out the account summary — just this invoice.
 * Route Handler GET is dynamic by default in Next 16, and `requireUser()`
 * re-checks the session because a proxy matcher is not a guarantee.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/shop/invoices/[id]/pdf">,
): Promise<Response> {
  const session = await requireUser();
  const limited = rateLimitedResponse(`shop-pdf:${session.user.id}`, PDF_RATE_LIMIT);
  if (limited) return limited;

  const { id } = await params;
  const [order, returns] = await Promise.all([
    getOrder(id),
    listReturns({ orderId: id, limit: 100 }),
  ]);

  if (!order) {
    return new Response("Not found", { status: 404 });
  }

  const url = new URL(request.url);
  try {
    const model = buildInvoicePdfModel(order, {
      showBalance: url.searchParams.get("balance") !== "0",
      returns: summariseReturns(returns),
    });
    const pdf = await renderInvoicePdf(model);

    return pdfResponse(
      pdf,
      invoiceFileName(model.documentNo),
      wantsDownload(request),
    );
  } catch (error) {
    // The browser only sees "error 500"; the log is where the cause lives.
    logger.error("Invoice PDF failed to render", {
      orderId: id,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return new Response("Could not build the invoice PDF.", { status: 500 });
  }
}
