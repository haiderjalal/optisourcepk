import { createElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { InvoiceDocument, type InvoiceData, type LogoImage } from "@/retail/features/invoice/InvoiceDocument";
import { logger } from "@/retail/lib/logger";
import { withinRateLimit } from "@/retail/lib/security/rate-limit";
import { isBrandingLogoUrl } from "@/retail/lib/security/logo";
import { clientIp, hashForKey } from "@/retail/lib/security/request";
import { imageTypeFromHeader } from "@/retail/lib/security/upload";
import { supabaseEnv } from "@/retail/lib/supabase/env";

const LOGO_TIMEOUT_MS = 3000;

/** A slow or broken logo must never stop the invoice from rendering. */
async function fetchLogo(url: string | null, supabaseUrl: string): Promise<LogoImage | null> {
  if (!url) return null;
  if (!isBrandingLogoUrl(url, supabaseUrl)) {
    logger.warn("Invoice logo refused: not from this shop's branding bucket", { event: "logo_refused" });
    return null;
  }
  try {
    // redirect: "error" so a redirect cannot send the server somewhere else.
    const res = await fetch(url, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS), redirect: "error" });
    if (!res.ok) return null;
    const data = Buffer.from(await res.arrayBuffer());
    const format = imageTypeFromHeader(data);
    return format ? { data, format: format === "png" ? "png" : "jpg" } : null;
  } catch (error) {
    logger.warn("Invoice logo unavailable", { detail: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

// Public: the random token in the URL is the only credential (it is what gets sent on WhatsApp).
export async function GET(request: Request, { params }: RouteContext<"/retail/i/[token]">) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) return new Response("Invoice not found.", { status: 404 });

  const { url, key } = supabaseEnv();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "retail" },
  });

  const ip = clientIp(request.headers);
  if (!(await withinRateLimit(supabase, "invoice_ip", hashForKey(ip)))) {
    logger.warn("Invoice requests rate limited", { event: "rate_limited", ip });
    return new Response("Too many requests. Try again in a minute.", { status: 429, headers: { "Retry-After": "60" } });
  }

  const { data, error } = await supabase.rpc("invoice_by_token", { p_token: token });

  if (error) {
    logger.error("Invoice lookup failed", { code: error.code });
    return new Response("Unable to load this invoice right now.", { status: 500 });
  }
  if (!data) {
    logger.warn("Invoice token not found", { event: "invoice_miss", ip });
    return new Response("Invoice not found.", { status: 404 });
  }

  const invoice = data as InvoiceData;
  const logo = await fetchLogo(invoice.shop.logo_url, url);
  const pdf = await renderToBuffer(
    createElement(InvoiceDocument, { data: invoice, logo }) as React.ReactElement<DocumentProps>,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Invoice-${invoice.order.order_no}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
