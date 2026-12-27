# Production readiness: what applies to this app

Status of each requested item as of 2026-12-28, checked against the code.
"Exists" means the code already has it. "Partial" means it is there but not
everywhere. "Missing" means it is not in the code. "Not applicable" means the
item does not fit this app.

## Speed

| Item | Status | Notes |
|---|---|---|
| Caching | Partial | Add `revalidate` and cache tags to product and stock reads. |
| Search debounce | Missing | No debounce anywhere in `src`. Add a shared hook. |
| Lazy-loaded images | Partial | No raw `<img>` tags. Five files use `next/image`. Check `priority` on above-the-fold images. |
| Image resizing / WebP | Partial | `next/image` handles format and size. Confirm the optimiser works on the hosting platform. |
| Pagination | Partial | `src/lib/list-pagination.ts` exists. Not every list uses it. |
| N+1 queries | Unknown | Needs an audit of the service files. |
| Compression | Unverified | Confirm it is on at the hosting layer. |
| Skeleton loaders | Partial | `loading.tsx` exists on several routes. Add it to the rest. |
| Optimistic UI | Partial | Only the retail offline queue. Apply to simple actions such as marking paid. |
| Layout shift | Unverified | Measure CLS on the main pages. |
| Responsive layout | Unverified | Check the main screens on a phone. |
| Empty states | Partial | Add where missing. |
| Page transitions | Optional | Low priority. |

## Security

| Item | Status | Notes |
|---|---|---|
| Password hashing | Not applicable in app code | Passwords are handled by Supabase Auth. Confirm this before saying so. |
| API keys on the server | Exists | Service-role keys are server-only. Re-check with a grep. |
| RBAC | Missing | No role checks found in the server code. This needs a roles model and a migration, so it needs approval. |
| SQL injection | Low risk | The Supabase client parameterises queries. Check for raw SQL strings. |
| Rate limiting | Partial | Inquiry, retail invoice and login throttle have it. Shop endpoints do not. Check whether `src/lib/rateLimit.ts` is in-memory, which breaks with several instances. |
| Cookie security | Partial | `httpOnly` and `sameSite: lax` are set. Confirm `secure` in production. |

## Reliability

| Item | Status | Notes |
|---|---|---|
| Stateless server | Mostly | Check the in-memory rate limiter. |
| Horizontal scaling and load balancer | Platform | Depends on the hosting plan, not app code. |
| Background queue | Partial | The outbox pattern exists for inquiries. A general queue is an architecture change and needs approval. |
| Circuit breaker | Missing | Applies to Resend and WhatsApp. Needs a library or pattern chosen, so it needs approval. |
| Idempotency keys | Missing | Applies to inquiry and order creation, so double submits cannot duplicate. Needs a unique key and a migration, so it needs approval. |
| Payment idempotency | Not applicable | The app takes no online payments. |
| Automatic backups | Partial | `backup.service.ts` exists. Confirm the schedule runs. |
| Structured logs | Partial | `src/lib/logger.ts` exists. Use it everywhere. |
| OpenTelemetry tracing | Partial | `@vercel/otel` is already a dependency. Configuring it needs approval. |
| API timeouts | Partial | Used for the logo fetch. Add to Resend and WhatsApp calls. |
| Integration tests | Partial | Several route tests exist. Add more. |
| Auto rollback | Platform | Deployment settings, not app code. |
| P95 latency | Needs tracing | Measure after tracing is in place. |

## Not applicable now

- "Millions of users": the app serves a single shop's team. Plan for scale later.
- Online payments and their idempotency: the app takes no online payments.

## Proposed order

1. **No approval needed (small, incremental):** search debounce, timeouts on external calls, rate limits on shop endpoints, skeletons and empty states on the remaining routes, `secure` cookie check, and the N+1 audit.
2. **Needs approval (architecture or schema):** RBAC, idempotency keys, OpenTelemetry configuration, circuit breakers, and moving the rate limiter to the database if it is in-memory.
