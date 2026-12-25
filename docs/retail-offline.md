# Retail offline mode

The retail shop (`/retail`) works without a connection. It has three parts.

1. **Installable app.** A service worker (`public/retail-sw.js`, scope `/retail/`) caches the app shell and static files. Navigations that fail fall back to `/retail/offline`.
2. **Read-only copy.** After each online visit, the shop's data (orders, customers, stock, expenses, totals, settings) is saved to the device. It is encrypted with a non-extractable AES-GCM key kept in IndexedDB (`retail-offline`). Offline pages under `/retail/offline/...` read from this copy.
3. **Changes made offline.** Orders, payments, status changes, expenses and stock changes are stored in an encrypted outbox on the device and sent in order when the device is online.

## Files

| Concern | File |
| --- | --- |
| Encrypted store (snapshot, key, outbox) | `src/retail/lib/offline/vault.ts`, `crypto.ts` |
| Snapshot build (server) | `src/retail/features/offline/snapshotBuilder.ts`, route `src/app/retail/snapshot/route.ts` |
| Outbox on the device (queue, flush, temp order ids) | `src/retail/features/offline/outbox.ts`, `outboxTypes.ts` |
| Shared rules for a queued change | `src/retail/lib/validations/offline.schema.ts` |
| Server apply, one change at a time | `src/retail/features/offline/syncOperations.ts`, route `src/app/retail/sync/route.ts` |
| Sync log (exactly-once) | `supabase/retail/0008_offline_sync.sql` |
| Viewer screens | `src/retail/features/offline/components/` |

## Sending changes

- A change is checked on the device before it is saved, and again on the server with the same rules. The server is the one that writes.
- Each change has a client-made id (`opId`). The server records each finished change in `retail.sync_operations`. A retry after a dropped connection returns the stored result instead of writing again.
- Changes are sent one at a time, oldest first. A connection failure or a server error that may succeed later stops the flush, so a later change never overtakes an earlier one.
- A new order is saved with a temporary id on the device. When the server saves it, the real id and number are stored, and any payment or status change queued for that order is sent with the real id.
- If an order is refused, changes queued for it are kept on the device and marked "Not saved". They are not sent.
- If an earlier attempt may have been half-saved (the log shows it started but did not finish), the change is marked "Needs review" and is not sent again automatically.

## Conflicts

- **Stock can go below zero.** A sale or stock change is never blocked for lack of stock. The server flags the item for review.
- **Two devices change one order.** The last change wins. If the status was changed elsewhere since this device last saw it, the result says so.
- **Price changed.** A new order whose price no longer matches the item's price is refused with the price shown, as it is online.

## Limits

- Delivery of an order needs a connection, because it records a payment and the delivery time.
- A new order taken offline has no prescription. Add it online.
- Totals, balances and stock on offline pages show the last saved copy until changes are sent.
- The copy holds at most 2000 orders, 5000 customers, 5000 items, and about 13 months of expenses.

## Sign-out

Signing out deletes the saved copy and any unsent changes on this device. If changes are waiting, the person is asked to confirm first. An expired session keeps unsent changes; they are sent after the next sign-in.

## Database

Apply `supabase/retail/0008_offline_sync.sql` after 0001 and 0002. It adds `retail.sync_operations` and three security definer functions (`claim_sync_operation`, `finish_sync_operation`, `release_sync_operation`). The log has no policies and no direct grants, so only these functions can reach it.
