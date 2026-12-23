import { registerOTel } from "@vercel/otel";

/**
 * Traces every request, server action and database call, so a slow page can be
 * traced to the query that made it slow. On Vercel the traces appear in the
 * project's Observability tab; running elsewhere, it adds no network calls.
 */
export function register() {
  registerOTel({ serviceName: "optisource" });
}
