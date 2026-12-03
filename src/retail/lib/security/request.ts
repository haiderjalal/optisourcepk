import { createHash } from "node:crypto";

const HOST_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

/**
 * The client's address, for rate limits and security logs. Vercel sets x-real-ip; failing
 * that, the rightmost x-forwarded-for entry is the one our edge appended. The leftmost
 * entry is whatever the client sent, so it is never trusted.
 */
export function clientIp(headers: Pick<Headers, "get">): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const forwarded = headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "unknown";
}

/** Keys for the rate limiter never hold a raw address or email: only this digest. */
export function hashForKey(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/** Only a plain host (optionally with a port) may be used to build links. */
export function safeHost(value: string | null | undefined): string | null {
  return value && HOST_PATTERN.test(value) ? value : null;
}
