# Trade inquiry offline

A visitor on the trade inquiry page (`/inquiry`) can send a request without a connection. Text-only requests are kept on the device and sent when the connection returns. A voice message always needs a connection.

## How it works

- **Keeping a request.** When the device is offline, or the send fails with no response, the request is stored in IndexedDB (`osp-inquiry-outbox`). Each record is encrypted with a non-extractable AES-GCM key (`src/retail/lib/offline/crypto.ts`, shared with the retail offline copy).
- **Request id.** Every submission gets a client-made id. A queued request keeps its id, so each retry is recognised by the server.
- **Sending.** Waiting requests are sent one at a time when the page opens and when the browser goes back online. A rate limit, a server error or a dropped connection leaves the request for the next attempt. A refusal (for example a changed form) marks the request on the device with the server's message, so the visitor can see it and discard it.
- **Duplicates.** The server records each request id with its reference (`public.inquiry_requests`, migration `0057`). A repeat returns the original reference and is not emailed again. Only the id and the reference are stored, with no name, phone or email.
- **Service worker.** `public/inquiry-sw.js`, scoped to `/inquiry`. It keeps the inquiry page and the built scripts and styles. API responses are never cached.

## Limits

- A visitor's device must have opened the page once while online, after the service worker was installed, before it can open offline.
- If the migration is not applied, the server skips the duplicate check and logs a warning. Repeats are then possible.
- Once a request is queued, the form is cleared. Discarding the queued request on the device removes it for good.

## Database

Apply `supabase/migrations/0057_inquiry_requests.sql`. The table has no policies and no grants to `anon` or `authenticated`. The only grant to `anon` is `claim_inquiry_request`, the one function visitors need.
