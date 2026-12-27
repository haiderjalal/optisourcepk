import type { RateLimitOptions } from "@/lib/rateLimit";

/**
 * Renders are the expensive reads in the back-office. A signed-in user gets
 * this many PDFs per window, which is far above normal use and stops a loop
 * or a runaway script from tying up the server.
 */
export const PDF_RATE_LIMIT: RateLimitOptions = { limit: 30, windowMs: 60 * 1000 };
