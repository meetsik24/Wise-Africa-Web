/* Idempotent seed: pnpm db:seed
 * Loads docs/research/{zanzibar-tours,safaris,brand}.json. Prices come from the client briefs:
 *  - Zanzibar tours: chart price per person (shared), private = Price on Request
 *  - Safaris: shared "From" price = suggested minimum (brief s.5), per person, min 2 guests;
 *    private = Price on Request; current website price (s.4) kept as reference.
 * Existing packages (matched by slug) are NOT overwritten, so admin edits survive re-seeding.
 */
import "dotenv/config";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import * as s from "./schema";

const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client, { schema: s });
const root = process.cwd();
const readJson = (f: string) => {
  const p = path.join(root, "docs/research", f);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
};

const ZNZ_IMAGES: Record<string, string[]> = {
  "ocean-boat-tours": ["explore-tour-1", "destination-2", "carousel-2"],
  "cultural-historical-tours": ["destination-5", "explore-tour-3", "gallery-4"],
  "nature-wildlife-tours": ["explore-tour-4", "gallery-6", "destination-7"],
  "beach-leisure-tours": ["destination-1", "carousel-1", "gallery-2"],
  "adventure-activities": ["explore-tour-5", "gallery-8", "explore-tour-6"],
  "combination-packages": ["packages-1", "packages-2", "destination-3"],
};
const SAFARI_IMAGES = ["packages-3", "packages-4", "destination-4", "destination-6", "destination-8", "destination-9", "explore-tour-2", "carousel-3", "gallery-1", "gallery-3", "gallery-5", "gallery-7", "gallery-9", "gallery-10", "gallery-11", "gallery-12"];
const img = (n: string) => `/images/legacy/${n}.jpg`;

async function upsertCategory(kind: "safari" | "zanzibar_tour", c: { slug: string; name: string; description?: string; sort?: number }) {
  const [row] = await db
    .insert(s.categories)
    .values({ kind, slug: c.slug, name: c.name, description: c.description ?? null, sort: c.sort ?? 0 })
    .onConflictDoUpdate({ target: [s.categories.kind, s.categories.slug], set: { name: c.name } })
    .returning();
  return row;
}

async function packageExists(slug: string) {
  const [p] = await db.select({ id: s.packages.id }).from(s.packages).where(eq(s.packages.slug, slug)).limit(1);
  return p?.id;
}

async function main() {
  // ---------- Settings ----------
  const brand = readJson("brand.json");
  const [existingSettings] = await db.select().from(s.settings).where(eq(s.settings.key, "site"));
  if (!existingSettings) {
    await db.insert(s.settings).values({
      key: "site",
      value: {
        companyName: "WiseAfrica Travel & Tours",
        tagline: brand?.tagline ?? "Zanzibar Tours & Tanzania Safaris",
        // Official contacts supplied by WiseAfrica (Dec 2026)
        phone: "+255 652 130 816",
        whatsapp: "+255 652 130 816",
        email: "info@wiseafricatravel.com",
        salesEmail: "sales@wiseafricatravel.com",
        address: "Old Custom House, Mizingani Road, Stone Town, Zanzibar",
        mapUrl: "https://maps.app.goo.gl/triPYR93yg7nt5TB6",
        officeHours: brand?.contacts?.officeHours ?? null,
        socials: {
          facebook: "https://www.facebook.com/share/1Cxh3e9NzW/",
          instagram: "https://www.instagram.com/wiseafrica_travela",
          tiktok: "https://www.tiktok.com/@wiseafrica_travel",
        },
        currency: "USD",
        bookingTerms:
          "All prices are indicative starting prices in USD, not a final quotation. WiseAfrica confirms your final price after checking travel dates, number of guests, accommodation, park and marine fees, flights and transport.",
        cancellationPolicy:
          "Cancellations 30 or more days before the service date: full refund minus a 10% administration fee. 15–29 days before: 50% refund. 14 days or less, or no-show: no refund. Changes must be requested at least 7 days before the service date. Approved refunds are processed within 7–14 business days. (Policy effective 5 May 2024 — confirm before launch.)",
        paymentTerms:
          "A 30% deposit secures your booking once WiseAfrica has confirmed the final price. The balance is due 14 days before the service date. Payments are processed securely by PayGrid (Briq) by card or mobile money; we never store card details.",
        depositPercent: 30,
      },
    });
    console.log("✓ settings");
  }

  // ---------- Admin ----------
  const email = (process.env.ADMIN_EMAIL || "admin@wiseafrica.local").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "ChangeMe123!";
  const [admin] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!admin) {
    await db.insert(s.users).values({
      name: "Administrator",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "super_admin",
    });
    console.log(`✓ super admin created: ${email} (change the password after first login)`);
  }

  // ---------- Zanzibar tours ----------
  const znz = readJson("zanzibar-tours.json");
  if (znz) {
    const cats = new Map<string, number>();
    for (const c of znz.categories) cats.set(c.slug, (await upsertCategory("zanzibar_tour", c)).id);
    let created = 0;
    for (const [i, t] of znz.tours.entries()) {
      if (await packageExists(t.slug)) continue;
      const [p] = await db
        .insert(s.packages)
        .values({
          kind: "zanzibar_tour",
          name: t.name,
          slug: t.slug,
          destination: "Zanzibar",
          durationLabel: t.duration,
          departurePoint: "Zanzibar",
          pickup: t.pickup ?? null,
          shortDescription: t.short_description,
          description: t.description,
          whatToBring: t.what_to_bring ?? [],
          confirmationNotes: t.needs_confirmation_notes ?? null,
          status: "published",
          publishedAt: new Date(),
          featured: i % 6 === 0,
          sort: i,
        })
        .returning();
      await db.insert(s.packageCategories).values({ packageId: p.id, categoryId: cats.get(t.category_slug)! });
      await db.insert(s.packagePriceOptions).values([
        {
          packageId: p.id,
          bookingType: "shared",
          label: "Per person",
          priceAmount: String(t.price_per_person_usd),
          priceBasis: "per_person",
          isFromPrice: false,
          minimumGuests: 1,
          sort: 0,
        },
        {
          packageId: p.id,
          bookingType: "private",
          label: "Private tour",
          priceAmount: null,
          priceBasis: "per_group",
          minimumGuests: 1,
          notes: "Private tour quotation on request.",
          sort: 1,
        },
      ]);
      const items = [
        ...(t.inclusions ?? []).map((text: string, sort: number) => ({ packageId: p.id, kind: "inclusion" as const, text, sort })),
        ...(t.exclusions ?? []).map((text: string, sort: number) => ({ packageId: p.id, kind: "exclusion" as const, text, sort })),
      ];
      if (items.length) await db.insert(s.packageItems).values(items);
      const pics = ZNZ_IMAGES[t.category_slug] ?? ["destination-1"];
      await db.insert(s.packageImages).values(
        pics.map((n, sort) => ({ packageId: p.id, url: img(pics[(sort + i) % pics.length]), alt: t.name, sort, isPrimary: sort === 0 })),
      );
      created++;
    }
    console.log(`✓ zanzibar tours: ${created} created (${znz.tours.length} in source)`);
  }

  // ---------- Safaris ----------
  const saf = readJson("safaris.json");
  if (saf) {
    const cats = new Map<string, number>();
    for (const c of saf.categories) cats.set(c.slug, (await upsertCategory("safari", c)).id);
    let created = 0;
    for (const [i, k] of saf.packages.entries()) {
      if (await packageExists(k.slug)) continue;
      const [p] = await db
        .insert(s.packages)
        .values({
          kind: "safari",
          name: k.name,
          slug: k.slug,
          destination: k.destination,
          circuit: k.circuit,
          durationDays: k.duration_days,
          durationNights: k.duration_nights,
          durationLabel: k.duration_label,
          departurePoint: k.departure_point,
          transport: k.transport,
          transportIncluded: k.transport_included,
          accommodation: k.accommodation,
          shortDescription: k.short_description,
          description: k.description,
          highlights: k.highlights ?? [],
          itinerary: k.itinerary ?? [],
          bestTime: k.best_time ?? null,
          currentWebsitePriceUsd: k.current_website_price_usd != null ? String(k.current_website_price_usd) : null,
          suggestedMinUsd: k.suggested_min_usd != null ? String(k.suggested_min_usd) : null,
          suggestedMaxUsd: k.suggested_max_usd != null ? String(k.suggested_max_usd) : null,
          status: "published",
          publishedAt: new Date(),
          featured: ["serengeti", "ngorongoro", "mikumi", "nyerere"].some((x) => k.slug.includes(x)),
          sort: i,
        })
        .returning();
      const catIds = (k.category_slugs as string[]).map((c) => cats.get(c)).filter(Boolean) as number[];
      if (catIds.length) await db.insert(s.packageCategories).values(catIds.map((categoryId) => ({ packageId: p.id, categoryId })));
      await db.insert(s.packagePriceOptions).values([
        {
          packageId: p.id,
          bookingType: "shared",
          label: "Shared safari",
          priceAmount: String(k.suggested_min_usd),
          priceBasis: "per_person",
          isFromPrice: true,
          minimumGuests: 2,
          notes: "Indicative starting price per person sharing; final price confirmed by WiseAfrica.",
          sort: 0,
        },
        {
          packageId: p.id,
          bookingType: "private",
          label: "Private safari",
          priceAmount: null,
          priceBasis: "per_group",
          minimumGuests: 1,
          notes: "Private vehicle / exclusive group — quotation on request.",
          sort: 1,
        },
      ]);
      const items = [
        ...(k.inclusions ?? []).map((text: string, sort: number) => ({ packageId: p.id, kind: "inclusion" as const, text, sort })),
        ...(k.exclusions ?? []).map((text: string, sort: number) => ({ packageId: p.id, kind: "exclusion" as const, text, sort })),
      ];
      if (items.length) await db.insert(s.packageItems).values(items);
      await db.insert(s.packageImages).values(
        [0, 1, 2].map((sort) => ({
          packageId: p.id,
          url: img(SAFARI_IMAGES[(i + sort * 5) % SAFARI_IMAGES.length]),
          alt: k.name,
          sort,
          isPrimary: sort === 0,
        })),
      );
      created++;
    }
    console.log(`✓ safaris: ${created} created (${saf.packages.length} in source)`);
  }

  // ---------- Default group discount (separate from chart prices) ----------
  const gd = await db.select().from(s.groupDiscounts).limit(1);
  if (!gd.length) {
    await db.insert(s.groupDiscounts).values({
      name: "Group of 4 or more (Zanzibar tours)",
      minGuests: 4,
      percent: null,
      active: false,
      notes: "Placeholder — set the discount in Admin. Applied on quotations only; never changes listed chart prices.",
    });
  }
}

main()
  .then(() => client.end())
  .catch(async (e) => {
    console.error(e);
    await client.end();
    process.exit(1);
  });
