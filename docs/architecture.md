# Architecture

## Shape

This is a lead-generation site, not a shop. There is no checkout, no payment
integration and no customer account. The conversion event is a **trade
inquiry**: the visitor builds a request list from the catalogue, submits
their details, and the trade desk replies with a written quotation.

```
Browser
   │
   ▼
Server Components (app/)            ← default; almost all of the site
   │
   ├── Client islands ("use client")
   │     · MobileNav (sheet state, closes on route change)
   │     · TiltCard (3D pointer tilt on the site's cards)
   │     · CatalogueBrowser (filter/sort)
   │     · CountUp (counts figures into view)
   │     · Request list + inquiry form
   │
   ▼
Route handlers (app/api/)           ← thin: rate limit → read body → validate → service
   │
   ▼
Services (services/)                ← business rules, notification
   │
   ▼
Data (data/)                        ← typed static catalogue
```

## Rendering

49 routes prerender at build time. Only `/api/health` and `/api/inquiries`
are dynamic. Category and product pages come from `generateStaticParams` over
`data/`, so adding a product adds its page, its sitemap entry and its
`Product` structured data with no further work.

### Why there is no `loading.tsx`

Deliberate. A root `loading.tsx` wraps every page in a Suspense boundary,
and React then streams the shell first and the real page inside a
`<div hidden>` that client script swaps in. On a site where nothing awaits
data that buys nothing and costs real content in the initial HTML, plus a
skeleton flash on pages that were already prerendered.

Add one back the moment a route genuinely awaits something — a live stock
lookup, a CMS fetch — and scope it to that route rather than the root.

## Client boundary

Server Components are the default. Client components exist only where
interaction requires them.

- The hero background (`components/three/HeroCanvas.tsx`, a historical folder
  name) is pure CSS. There is no WebGL and no Three.js in the project.
- The hero photograph, its lens overlay and the warehouse section are server
  components. Their motion is CSS.
- `MobileNav` is the only client code in the header. It keeps the sheet
  open-state and closes it on route change without an effect.

## Motion

Motion is decorative, so it lives in CSS and costs no JavaScript. The rules
are in `src/app/globals.css`.

- **Scroll reveals.** `Reveal`, `Stagger` and `StaggerItem` add the `.reveal`
  and `.stagger` classes. The motion comes from `animation-timeline: view()`.
  It applies only inside `@supports ((animation-timeline: view()) and
(animation-range: entry))` and `prefers-reduced-motion: no-preference`.
  Browsers without support show the page static. Nothing is hidden in the
  markup, so there is no flash and no dependency on hydration.
- **Reading progress.** A fixed bar in the site layout grows with
  `scroll(root)`. It is decorative and hidden from assistive technology.
- **Load-time entrances.** Hero and page-header copy rise in on first paint
  with `motion-safe:animate-rise` and a short stagger.
- **Lens graphic.** `LensFocus` is an inline SVG. Its rays draw in, its focal
  point pulses and its dashed ring turns, all behind `motion-safe:`.
- **Counters.** `CountUp` is a small client component. It renders the final
  figure on the server, so crawlers and no-JS readers get the real number. It
  counts up once it scrolls into view, and it respects reduced motion through
  `usePrefersReducedMotion`.
- **3D cards.** `TiltCard` is a client component that wraps the site's cards.
  The pointer position goes straight into CSS custom properties, so there is no
  re-rendering. The card turns up to 10° toward a mouse, a blue glare follows
  the pointer, and icon badges lift off the card plane. Touch and pen get the
  flat card. Every effect is gated on fine pointers and on
  `prefers-reduced-motion`, and the motion CSS lives in `.tilt-card`.
- **Framer `motion`** is used only on `/catalogue` (filter layout) and
  `/inquiry` (form feedback). Product pages do not load it.

## Security headers

`next.config.ts` sets `X-Frame-Options: DENY` and `frame-ancestors 'none'` on
every route, so no page can be embedded in another site. It also sets HSTS,
`nosniff`, a referrer policy, a permissions policy, `X-Permitted-Cross-Domain-
Policies: none` and `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
The header tests live in `tests/security-headers.test.ts`. See
`docs/security-report.md` for the full pass.

The development-only invoice preview at `/api/dev/invoice-preview` answers 404
unless `NODE_ENV` is `development`, so it is never served on Vercel.

A full `Content-Security-Policy` is deliberately not set. It needs a
per-request nonce, and Next only applies a nonce when a page renders
dynamically. The marketing pages are prerendered static HTML. Adding a nonce
CSP would make every page dynamic, which is a decision for the owner before it
is taken. See the Next.js CSP guide.

## The request list

`features/inquiry/quoteStore.ts` is a module-level external store read
through `useSyncExternalStore`.

Why not `useState` plus a mount effect: the store gives a stable **server**
snapshot (so hydration cannot mismatch), reads `localStorage` exactly once on
first subscribe, and syncs across browser tabs through the `storage` event —
without a mount effect that writes state. Any client component can call
`useQuote()` directly; there is no provider to wrap.

The store itself is catalogue-free (see _Payload budget_), so a saved line is
shape-validated on read and resolved later: `useQuoteItems` drops anything
that no longer matches a product and prunes it from storage, because the
catalogue changes more often than a visitor's saved list.

## Validation

`src/lib/validations/inquiry.ts` is the single schema. The form and the route
handler both run it, so client rules can only ever be a faster copy of the
server's — never a different set.

## Inquiry pipeline

```
POST /api/inquiries
   │
   ├─ rate limit          fixed window, 5 per 10 min per client IP
   ├─ content type        415 unless application/json
   ├─ size ceiling        413 above 32 KB (declared, then measured)
   ├─ parse JSON          400 on malformed body
   ├─ Zod validate        422 with field errors
   ├─ honeypot            accepted silently, never processed
   │
   ▼
acceptInquiry()  (services/inquiry.service.ts)
   ├─ mint a reference (OSP-YYYYMM-XXXXX)
   ├─ resolve lines against the catalogue
   └─ log the event (structured, no personal data)

response 200 with the reference                ← returned immediately

after() → notifyInquiry()  (services/inquiry.service.ts)
   └─ send via Resend — failure is logged with the reference
```

Delivery runs after the response with Next's `after()`, so a slow or failing
email provider never delays the visitor. The trade-off: a failed send is logged
but not retried, and nothing else persists the inquiry. The visitor is told to
call if they do not hear back, rather than being asked to retype everything.
Durable storage (a Supabase table with retry) is the next step if inquiry
volume or loss risk grows.

### Known ceilings

- **Rate limiting** is a process-local `Map`. It holds for a single Vercel
  instance. Swap `src/lib/rateLimit.ts` for Upstash or Vercel KV if inquiry
  volume spreads across regions.
- **Client identity** is the _rightmost_ `X-Forwarded-For` hop, which the
  nearest proxy appends. The leftmost hop is whatever the client sent, so
  keying on it let a caller rotate a fake address past the limit. This
  assumes the platform appends to the chain rather than overwriting it. Verify
  that on the production deployment once a real request has been traced.
- **The shop login** (`features/shop/auth/actions.ts`) still reads the
  leftmost hop. Switch it to `clientKey()` as part of the back-office work.
- **Catalogue** is a static TypeScript array. Every consumer already reads it
  through accessors (`getProduct`, `getProductsByCategory`, and friends), so
  moving it behind Supabase means rewriting those functions and nothing else.
- **Filtering** happens in the browser. Correct for a few dozen lines; move
  to `searchParams` plus a server query once the catalogue needs pagination.

## Payload budget

Measured against a production build, gzipped, as served. These figures predate
the motion and photography pass and should be re-measured before the next
release.

| Route          | Initial JS | HTML  |
| -------------- | ---------- | ----- |
| `/`            | 203 KB     | 37 KB |
| `/about`       | 199 KB     | 15 KB |
| `/catalogue`   | 245 KB     | 27 KB |
| `/inquiry`     | 249 KB     | 13 KB |
| product detail | 241 KB     | 20 KB |

Roughly **152 KB of that is React plus the App Router client runtime** — the
floor for this stack. The application's own code is the remaining ~50 KB.
Fonts add 79 KB once (two preloaded variable faces, immutable and cached).

Three rules keep it there:

1. **Nothing heavy in the root layout or the header.** The header renders on
   every page, so anything it imports is site-wide. It therefore uses a
   passive scroll listener rather than a motion value, CSS rather than a
   presence library for the mobile sheet, and `useQuote` rather than
   `useQuoteItems`.

2. **The catalogue never reaches the client as JavaScript.** It used to: the
   header's badge count pulled `useQuote` → `quoteStore` → `data/products`,
   shipping all 23 KB of product data to every visitor to render a number.
   `quoteStore` now imports nothing from `@/data` — a saved line is just a
   product id and a quantity. Catalogue pages pass products to client
   components as props, which travel in the RSC payload — not the bundle.

3. **Animation libraries are opt-in per page.** Scroll reveals, the progress
   bar, the hero graphic and the photo bands are CSS and cost no JavaScript.
   `CountUp` and `MobileNav` are small client components. `motion` loads only
   on `/catalogue` (filter layout animations) and `/inquiry` (form feedback).
   Every other page ships none of it.

Also split out: the inquiry form with its Zod schema and React Hook Form
(~100 KB, loaded after the inquiry page paints).

Photography is served through `next/image` from the brand-book files, which
are imported statically. Each one is resized and encoded to modern formats on
demand, and the blur placeholder is generated at build time.

## Pricing and order quantities

The catalogue publishes **neither unit prices nor minimum order quantities**,
by decision. Trade pricing moves with volume, account tier and landed cost, so
any published figure would be wrong for most customers.

That decision is enforced end to end, not just hidden in the UI:

- `Product` carries no `indicativePrice` and no `moq` — there is no stale
  number to leak.
- The request list is a product id plus a quantity. Quantities are a plain
  count from 1, with no minimum to clamp against.
- `Product` structured data emits an `Offer` with availability and seller but
  **no `price`** — advertising a figure the page does not show would be
  misleading, and would risk a Google rich-result mismatch.
- The trade-desk notification lists lines and requested quantities only.

Lead time (ex-stock vs indent) and the unit a line is counted in are still
published — those are facts about supply, not commercial terms.

## SEO

- Metadata on every route, with a title template and canonical URLs
- `Organization` in the root layout; `BreadcrumbList` from `PageHeader`;
  `Product` on detail pages; `FAQPage` on `/contact`
- `sitemap.ts` generated from the catalogue data
- `robots.ts` blocks indexing on any non-production Vercel environment

## Accessibility

- Skip link, one `h1` per page, hierarchical headings
- A single focus-visible ring defined once in `globals.css`
- Form fields wire `aria-invalid` and `aria-describedby` through a render
  prop, so every validation message is reachable by a screen reader
- Live regions on filter results, submission status and add-to-list feedback
- `prefers-reduced-motion` honoured globally and per component
- All decorative layers — grids, glows, schematics, the whole canvas — are
  `aria-hidden`

## Back-office label printing

The `/shop` back-office prints stock labels on a TSC TE244 by sending TSPL to a
small helper on the shop PC (`tools/label-printer`), which hands it to the
Windows print queue. It lives outside the Next.js build and adds no
dependencies. See [label-printing.md](./label-printing.md).
