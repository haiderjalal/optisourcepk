<!-- Note (2026-12-04): the retail schema and /retail merge are on this branch; nothing is deployed to main yet. -->
# Retail optical shop: plan and open decisions

Status: the retail schema script is written and checked in a scratch database. Nothing has been run against a Supabase project. No `/retail` route has been built, and no code from the OpticShop website has been merged.

Branch: `feature/retail-schema`, worktree `D:\Projects\optisourcepk-retail-schema`, based on `chore/hide-rx-monthly-sales` at `10157e4`. Based on that branch, not `main`: `main` has migrations 0001–0038 only, and the schema in use runs to 0052.

## 1. Current `/shop` architecture

- **Routes:** `src/app/shop/(app)/…` (about 50 pages), with `src/app/shop/layout.tsx` and a login page at `src/app/shop/login`.
- **Access gate:** `src/proxy.ts` covers `/shop` and `/shop/:path*` only, and redirects to `/shop/login` without a Supabase session. `/retail` would need its own matcher or a shared check.
- **Feature code:** `src/features/shop/<area>` holds UI, server actions, PDF documents and label printing. Areas include orders, rx, stock, products, purchases, customers, suppliers, ledger, expenses, returns, reports and trash.
- **Services:** `src/services/shop/*.service.ts` (about 18 files). There are about 120 `.from(` table queries in services alone, and 24 `.rpc(` calls across services and features.
- **Supabase client:** `src/lib/supabase/server.ts` and `browser.ts`. Neither sets a schema, so every query goes to `public`.
- **Database:** one migration chain, `supabase/migrations/0001` to `0052`. It defines 17 tables, 8 views, 35 functions, 25 RLS policies, and 5 enums with 3 sequences.
- **Business rules live in SQL:** invoices are atomic RPCs (`issue_invoice`, `void_invoice`, `adjust_stock`, `record_purchase`, and others). Triggers freeze issued invoices. The ledger is append-only, and invoice numbers come from a gapless counter.
- **Access model:** every policy is `to authenticated using (true)`, so any logged-in user sees everything. This is designed for a single owner login.
- **Types:** `src/types/database.ts` is hand-written from `0001` only and is stale. Its own header says so.

## 2. What the retail copy needs

**Done (schema only):** `supabase/retail/0001_retail_schema.sql`. It creates schema `retail` with the same 17 tables, 8 views, 35 functions, 58 indexes, 144 constraints, 15 triggers, 25 policies, enums and sequences. It seeds only the invoice counter. It does not touch `public`.

How it was produced: the 52 migrations were replayed into an in-memory PostgreSQL (PGlite, PostgreSQL 17). The resulting `public` schema was renamed to `retail` and read back from the catalog. Nothing was copied by hand.

How it was checked:
- Runs cleanly in an empty database as one transaction.
- Object counts match the replayed source.
- Nothing is created in `public`.
- A smoke test passes: an invoice is numbered and posted to the ledger, edits to issued invoices are refused by the freeze triggers, and voiding nets the ledger to zero.

Not yet checked: a real Supabase project. Use PostgreSQL 15 or newer, and add `retail` to the exposed schemas before the app can use it.

**Deliberate differences from the wholesale grants:**
- `anon` gets nothing on retail objects.
- `TRUNCATE`, `REFERENCES`, `TRIGGER` and `MAINTAIN` are not granted. `TRUNCATE` skips RLS.

**Still to do for `/retail` (needs your approval first):**
- A schema-aware Supabase client, `db: { schema: 'retail' }`, and shared feature code rather than a copy of 50 pages. CLAUDE.md asks for reuse.
- A route gate for `/retail` in `src/proxy.ts`.
- Retail-specific settings: shop name, invoice text and company details. `src/features/shop/pdf/company.ts` hard-codes the wholesale business.
- Any new environment variables, which need approval under CLAUDE.md.
- Tests for the schema. The smoke test currently lives in a scratch folder, not in the repo.

## 3. The OpticShop website

- **Location:** `D:\Projects\opticshop`. It is its own git repository, `origin` is `https://github.com/haiderjalal/opticshop.git`, and its latest commit is `4189049`. It has an uncommitted change to `.env.example`, which I left alone.
- **What it is:** a separate Next.js 16 app, "counter software for optical shops". It is built to be resold, with one Supabase project per shop and branding set in a `settings` table.
- **Its schema** (two migrations): `settings`, `staff`, `customers`, `items`, `orders`, `order_items`, `payments`, `expenses` and `rate_limits`. It is a different model from `/shop`: no lens-power grid, no ledger, and staff-only RLS.
- **Nested copy:** `D:\Projects\optisourcepk\opticshop` is an untracked clone of the same repository. It has its own `.git`, and this repo's `git status` shows it as `??`. A `git add -A` in `optisourcepk` could pick it up as an embedded repository. I did not touch it.

## 4. Open decisions for you

1. **Decided: `retail` schema in the same Supabase project.** Consequences to accept or change:
   - Any authenticated user of the project can read and write retail data. The retail policies copy the wholesale `using (true)` rule, so tightening them is a separate step.
   - Exposing `retail` in the Data API is a project-wide setting, and so is the auth user pool.
   - The script can run on the existing project as-is: it creates only the `retail` schema and changes nothing in `public`. It must still be run by you, in the SQL editor, once.
   - The separate-project option (recommended earlier, for isolation) remains available if the data needs stronger separation later.
2. **Decided: retail uses the same login as wholesale.** Consequences to accept or change:
   - Whoever signs in as the owner sees and edits both wholesale and retail. There is no separate retail account.
   - Any user added to the project's auth later also gets access to both schemas, because the policies are `using (true)`. Adding staff logins needs the policies tightened first.
   - Moving to separate logins later means changing the retail policies (for example to OpticShop's `is_staff` model), so it stays possible.
3. **Decided: keep the OpticShop code apart.** It stays in its own repo (`D:\Projects\opticshop`) with its own deployment. Shared pieces such as logging, rate limiting and PDFs can be extracted later, if needed.
   - The nested `opticshop` folder inside `optisourcepk` is an untracked clone. The owner chose to leave it in place. Take care not to `git add` it from `optisourcepk`.
4. **Scope of the retail copy.** The script is a full copy, including RX, daily stock, returns and trash. Keep all of it, or trim it to the core? Trimming after the fact needs a new migration.

## 5. Findings for the wholesale app (not changed)

- **`TRUNCATE` on append-only tables, probably.** No migration revokes `TRUNCATE`. On a stock Supabase project the default grants give `authenticated` every table privilege, and `TRUNCATE` ignores RLS. A logged-in user could therefore empty `ledger_entries` or `stock_movements`. Check on the live project with `select has_table_privilege('authenticated', 'public.ledger_entries', 'TRUNCATE');`. I have not verified this against the live database.
- **Sequence access for `anon`, probably.** The migrations revoke `anon` from tables and functions but not from sequences. Check with `select has_sequence_privilege('anon', 'public.order_no_seq', 'nextval');`.
- **`main` is behind.** It lacks migrations `0039` to `0052`. Any release needs the branch tip.
- **`src/types/database.ts` is stale.** It describes `0001` only.

## 6. The /retail dashboard (built, read-only)

Scope, as set by the owner: `/shop` is the wholesale back office (RX orders, invoices). `/retail` holds only the retail shop dashboard and its detail pages.

- **Pages:** `/retail` (Today: sales, cash, owed, running low; recent orders; customers owing), `/retail/orders/[id]` (order, lines, totals), `/retail/customers/[id]` (balance and statement).
- **Data:** reads the `retail` schema through `src/lib/supabase/retail.ts`. The shared cookie and fetch options are in `src/lib/supabase/server.ts` (`getSupabaseServerOptions`).
- **Access:** same owner login. `src/proxy.ts` gates `/retail`, and `src/server/retail/dal.ts` re-checks the session. Login returns to `/retail` when asked.
- **Types:** `src/types/retail-database.ts`, hand-written for the tables and views these pages use. Regenerate once the schema is live.
- **Not built:** creating or editing retail orders, payments or customers; stock lists; product pages. Those are later steps.
- **Checks run:** typecheck, ESLint and Prettier on the new files, and a production build. The gate was checked on the built server: signed-out requests to `/retail` redirect to `/shop/login?next=/retail`.
- **Not checked:** the pages against a live project. The `retail` schema has not been run or exposed, so the dashboard would fail to load data until it is.

## 7. Schema move: OpticShop database into the retail schema

Decision (owner): move OpticShop into this project, not keep its own Supabase project.

- supabase/retail/0001_init.sql and 0002_security_hardening.sql are OpticShop's two migrations with every public.* reference moved to retail. They replace the earlier wholesale-copy script, which was removed.
- Checked by replaying both files into a scratch Postgres with auth and storage stubs: they run cleanly, create 11 retail tables, 14 policies and 15 functions, create no public objects, and anon has no table access.
- Not checked: pg_trgm indexes (the scratch Postgres lacks the extension), real Supabase grants, and the storage bucket against the live project.
- Data is not moved. Its Supabase project (fryttjnqfqvtpkqxqsqm) is not connected to this account. The owner needs to export the data.
- The /retail pages built in section 6 read the old wholesale-copy tables, so they break against this schema. They are replaced when the OpticShop app code is merged.

## 8. The merged retail app (OpticShop under /retail)

Owner decisions: move OpticShop into this project (section 7); same login as wholesale; /shop and /retail stay separate sections.

- **Code:** OpticShop's 93 files, copied into `src/retail/` (components, features, lib, types, constants, styles) and `src/app/retail/` (the (app) pages and the public invoice route `i/[token]`). Imports were rewritten to `@/retail/...`.
- **Routes:** `/retail` is the dashboard; `/retail/orders`, `/retail/inventory`, `/retail/expenses`, `/retail/reports`, `/retail/settings`, `/retail/customers/[id]`. Internal links and `revalidatePath` calls were rewritten to match.
- **Database:** every query goes through `src/retail/lib/supabase/server.ts`, which targets the `retail` schema (`db: { schema: "retail" }`). Same project URL and key as `/shop`.
- **Sign-in:** the shared `/shop/login`. OpticShop's own login page and sign-up were not copied; sign-out returns to `/shop/login`. The first signed-in user becomes the retail owner (`claim_owner`), as in OpticShop.
- **Gate:** `src/proxy.ts` covers `/retail`. `/retail/i/*` (the WhatsApp invoice link) is public, as in OpticShop.
- **Styles:** `src/retail/styles/retail.css` is a separate Tailwind entry. Its theme tokens are prefixed `retail-` (for example `rounded-retail-xl`, `font-retail-sans`), and its base rules are scoped to `.retail-root`, so /shop's utilities and typography do not change.
- **Dependencies added:** `@base-ui/react`, `cmdk`, `next-themes`, `sonner`, `tw-animate-css`, `cn`.
- **Not carried over:** OpticShop's strict nonce CSP. Its proxy set one per request, and Next needs the root layout to render per request to apply it. Doing that here would make the whole public site dynamic, so /retail uses the same headers as /shop. The rate limits and row level security in the database still apply.
- **Data:** not moved. Its Supabase project is not connected to this account.
- **Checks:** typecheck, ESLint and a production build pass. The copied unit tests pass (13 of 13). Signed-out requests to /retail, /retail/orders and /retail/nope redirect to /shop/login; /shop and /shop/login behave as before. The invoice route returns 500 here because the placeholder Supabase URL is unreachable.
- **Not checked:** any page against live data.

## 9. What was and was not done

- **Done:** worktree and branch `feature/retail-schema`; the retail script; the scratch verification; this plan.
- **Not done:** no run against any Supabase project; no migration applied; no `/retail` route; no OpticShop code merged; nothing pushed; `main` and `chore/hide-rx-monthly-sales` untouched.
