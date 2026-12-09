/** The largest invoice number a search sends: past it, Postgres refuses the integer. */
const MAX_INVOICE_NO = 2_147_483_647;

/** "123", "#123", "INV-123", "inv 123" and "Invoice #123" all read as 123. */
const INVOICE_NO_PATTERN = /^(?:inv(?:oice)?[\s.#-]*|#\s*)?(\d+)$/i;

/**
 * The invoice number a search term names, or null when it names none — so
 * the term is searched as a shop or owner name instead.
 */
export function parseInvoiceNo(term: string): number | null {
  const match = INVOICE_NO_PATTERN.exec(term.trim());
  if (!match) return null;

  const invoiceNo = Number(match[1]);
  if (invoiceNo < 1 || invoiceNo > MAX_INVOICE_NO) return null;
  return invoiceNo;
}
