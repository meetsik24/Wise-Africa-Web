# WiseAfrica Travel & Tours — website & admin dashboard

Public website (Zanzibar tours + Tanzania safaris, booking requests, online payment) and a staff admin
dashboard (catalog, prices, bookings lifecycle, payments, CRM, reports, staff roles, audit log) in one
Next.js 16 app backed by Postgres. Payments go through **PayGrid by Briq** (card + mobile money).

Built from the client briefs in `docs/briefs/` — see `docs/ARCHITECTURE.md` for structure and conventions and
`docs/research/` for the researched content, the live-site audit and the PayGrid API spec.

## Quick start (local)

Requirements: Node 22+, pnpm 9, Postgres 15+.

```bash
pnpm install
cp .env.example .env          # set DATABASE_URL, SESSION_SECRET (openssl rand -base64 48), ADMIN_EMAIL/PASSWORD
createdb wiseafrica
pnpm db:migrate               # apply drizzle/ migrations
pnpm db:seed                  # 32 Zanzibar tours + 18 safaris at brief prices, settings, first super admin
pnpm dev                      # http://localhost:3000  — admin at /admin
```

The seed creates the first admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (10+ characters); there is no default password.
Staff change their own password under **Admin → My account**.

Without `PAYGRID_API_KEY` (and outside production) payments run in **TEST MODE** against a local PayGrid
simulator at `/pay/simulator/...`, exercising the same signed-webhook + verification code path.

| Script | |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Next.js |
| `pnpm test` | Vitest unit tests (pricing rules, booking rules, catalog schemas, PayGrid signature/amounts) |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:seed` / `pnpm db:studio` | Drizzle |

## What's included

**Website** — Home; `/zanzibar-tours` (6 categories, each tour with name, image, short description, duration,
USD per-person price, Book Now); `/safaris` with the 8 brief categories + departure filter; `/services`
(Transfer USD 25, Car Hire USD 55 with Toyota Alphard, Toyota Noah & Volkswagen — selectable in `/book`);
`/destinations` destination hubs; `/blog` travel articles; custom SEO landing pages; detail pages with
shared and private prices shown separately ("From USD … per person", "Minimum N guests", private "Price on
Request"), Markdown descriptions with internal links, itinerary, inclusions/exclusions; `/book` request form
(server-computed estimate, never a final quote); About, Contact, Terms; `/pay/<token>` secure payment page;
dynamic XML sitemap, robots, Google Search Console verification, automatic 301 slug redirects, JSON-LD.

**Admin** (`/admin`, role-based: Super Admin, Manager, SEO Editor, Sales, Accountant, Operations)
- Tours & Packages: add/edit/duplicate/archive/delete, multiple Shared/Private price options (per person or
  per group, min/max guests, valid from/to, Price on Request), inclusions/exclusions lists, categories,
  images (upload, alt text, reorder, primary), on-page SEO fields (H1 override, Meta Title, Meta Description,
  OG image), internal link picker, automatic 301 redirects on slug change, Draft/Published/Unavailable/Archived
  with publish validation, preview.
- Services (`/admin/services`): manage Transfer, Car Hire and add-on services (prices, vehicle options, images/alt, SEO).
- Content & Pages (`/admin/content`): create/publish Blog posts, Destination pages, custom SEO Landing pages, and
  customize headings, copy and SEO metadata on core website pages.
- SEO & Redirects (`/admin/seo`): Google Search Console meta verification tag, live `/sitemap.xml` & `/robots.txt`
  links, and automatic/manual 301/302 URL redirects.
- Categories and group discounts (kept separate — never change listed prices).
- Bookings: lifecycle New Inquiry → … → Completed (+ Cancelled/Refunded); staff must **confirm the final
  price** before a booking can await payment; timeline, notes, assignment, CSV export.
- Payments: PayGrid payment links (deposit % / balance), verified + idempotent webhooks, manual payments
  (cash/bank/mobile money), refunds (recorded), reconciliation.
- Dashboard KPIs & charts, Customers, Calendar, Reports (CSV), Staff, Notifications, Messages, Settings,
  Audit log of every change (incl. old → new prices).

## Deploying (Vercel + Neon)

1. Create a Postgres database (e.g. Neon via the Vercel Marketplace) and set `DATABASE_URL`.
2. Set env vars from `.env.example` in Vercel: `SESSION_SECRET`, `NEXT_PUBLIC_SITE_URL` (the real https
   domain — used for canonical URLs, sitemap and PayGrid redirect/webhook URLs), `PAYGRID_API_KEY`,
   `PAYGRID_WEBHOOK_SECRET`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN` (Vercel Blob for image uploads).
3. Run `pnpm db:migrate` and `pnpm db:seed` against the production database once.
4. Schedule `GET /api/payments/reconcile` every ~10 minutes with header `Authorization: Bearer $CRON_SECRET`
   (re-checks pending PayGrid payments and expires stale links).
5. In the PayGrid dashboard, set the webhook URL to `https://<domain>/api/payments/paygrid/webhook`.

## Before go-live — needs the client

- **PayGrid / Briq** (see `docs/research/paygrid.md` → "Questions for Briq/PayGrid"): live + test API keys,
  webhook signing key (from Briq support), confirmation that foreign Visa/Mastercard work in **USD**, whether
  USD amounts are in dollars or cents (`PAYGRID_AMOUNT_UNIT`), checkout link lifetime, refunds process.
- **Prices to double-check with suppliers**: Scuba Diving $110 and Parasailing $82.50 look low vs market;
  Katavi $900 looks low; Kilimanjaro $610–750 is far above day-hike rates. All seeded prices are the brief's
  indicative starting prices and can be edited in Admin.
- **Photos**: replace the template stock images (they show places outside Tanzania) with real Zanzibar and
  Tanzania photos — Admin → Tours & Packages → Images, and the hero/category images in `public/images/`.
- **Cancellation policy** text in Admin → Settings (carried over from the old site, effective 5 May 2024).
- Contacts are set: WhatsApp/phone +255 652 130 816, info@ and sales@wiseafricatravel.com, office at the Old
  Custom House, Mizingani Road, Stone Town; Facebook, Instagram and TikTok (editable in Admin → Settings).
- Fees/inclusions flagged "to be confirmed" in tour content (marine/conservation/entrance fees) before
  advertising any tour as all-inclusive.

## Legacy

The previous static template and its PHP handlers are kept in `legacy/` for reference only. They contained a
hard-coded database password and stored raw card data — **rotate that MySQL password** wherever it was used and
delete any `payments` table holding card numbers.
