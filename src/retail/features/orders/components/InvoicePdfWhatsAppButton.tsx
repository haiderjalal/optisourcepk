"use client";

import { useMemo, useState } from "react";
import { FileTextIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";

import {
  createPdfLoader,
  isAbortError,
  sharePdfFile,
} from "@/features/shop/pdf/sharePdf";
import { buttonVariants } from "@/retail/components/ui/button";
import { cn } from "@/retail/lib/utils";

interface InvoicePdfWhatsAppButtonProps {
  /** The invoice PDF, e.g. `/retail/i/<share token>`. */
  pdfUrl: string;
  orderNo: number;
  /** The invoice message, sent with the PDF as its caption. */
  message: string;
  /** wa.me link to the customer's chat, opened when the PDF has to be attached by hand. */
  whatsappLink: string;
  variant?: "default" | "outline";
  className?: string;
}

/**
 * Send the invoice as a PDF on WhatsApp.
 *
 * A wa.me link can carry text only, so the PDF goes through the device's share
 * sheet: on a phone, pick WhatsApp and the PDF is attached with the message.
 * Where the browser cannot share files (most computers), the PDF is downloaded
 * and the customer's WhatsApp chat opens for it to be attached.
 *
 * The PDF starts loading on hover or focus, so the share sheet can open
 * straight from the click.
 */
export function InvoicePdfWhatsAppButton({
  pdfUrl,
  orderNo,
  message,
  whatsappLink,
  variant = "outline",
  className,
}: InvoicePdfWhatsAppButtonProps) {
  const [busy, setBusy] = useState(false);
  const fileName = `Invoice-${orderNo}.pdf`;
  const loader = useMemo(
    () => createPdfLoader(pdfUrl, fileName),
    [pdfUrl, fileName],
  );

  async function send() {
    setBusy(true);
    try {
      const file = await loader.load();
      const outcome = await sharePdfFile(file, {
        title: `Invoice #${orderNo}`,
        text: message,
      });
      if (outcome === "downloaded") {
        toast.success(
          "Invoice PDF downloaded. Attach it in the WhatsApp chat that opens.",
        );
        window.location.assign(whatsappLink);
      }
    } catch (caught) {
      if (isAbortError(caught)) return;
      toast.error(
        caught instanceof Error
          ? caught.message
          : "Could not prepare the invoice PDF.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={send}
      onPointerEnter={loader.prefetch}
      onFocus={loader.prefetch}
      disabled={busy}
      className={cn(
        buttonVariants({ variant, size: "lg" }),
        "rounded-retail-xl",
        className,
      )}
    >
      {busy ? <Loader2Icon className="animate-spin" /> : <FileTextIcon />}
      {busy ? "Preparing PDF…" : "Send PDF on WhatsApp"}
    </button>
  );
}
