import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, bookingCounters, notifications, rateLimits, settings } from "@/db/schema";
import { clientIp } from "@/lib/auth";
import { mergeSiteText, type SiteText } from "@/lib/site-text";

// ---------- Audit ----------
export async function audit(
  userId: number | null,
  action: string,
  entity: string,
  entityId: string | number | null,
  diff?: unknown,
) {
  let ip: string | null = null;
  try {
    ip = await clientIp();
  } catch {
    ip = null; // outside a request (seed scripts)
  }
  await db.insert(auditLogs).values({
    userId,
    action,
    entity,
    entityId: entityId == null ? null : String(entityId),
    diff: diff === undefined ? null : (diff as object),
    ip,
  });
}

/** Shallow diff of changed keys: { key: [old, new] } */
export function diffObjects(before: Record<string, unknown>, after: Record<string, unknown>) {
  const out: Record<string, [unknown, unknown]> = {};
  for (const k of Object.keys(after)) {
    const a = before[k];
    const b = after[k];
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) out[k] = [a ?? null, b ?? null];
  }
  return out;
}

// ---------- Notifications ----------
export async function notify(type: string, title: string, body?: string, link?: string) {
  await db.insert(notifications).values({ type, title, body, link });
}

// ---------- Booking reference WA-YYYY-NNNN ----------
export async function nextBookingReference(now = new Date()): Promise<string> {
  const year = now.getUTCFullYear();
  const [row] = await db
    .insert(bookingCounters)
    .values({ year, last: 1 })
    .onConflictDoUpdate({ target: bookingCounters.year, set: { last: sql`${bookingCounters.last} + 1` } })
    .returning({ last: bookingCounters.last });
  return `WA-${year}-${String(row.last).padStart(4, "0")}`;
}

// ---------- Rate limiting (fixed window, DB-backed so it works across serverless instances) ----------
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const ip = await clientIp().catch(() => "unknown");
  const key = `${bucket}:${ip}`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStart: new Date() })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStart} < now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStart: sql`CASE WHEN ${rateLimits.windowStart} < now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE ${rateLimits.windowStart} END`,
      },
    })
    .returning({ count: rateLimits.count });
  return row.count <= limit;
}

// ---------- Settings ----------
export interface SiteSettings {
  companyName: string;
  tagline: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  salesEmail: string | null;
  address: string | null;
  mapUrl: string | null;
  officeHours: string | null;
  socials: Record<string, string | null>;
  currency: string;
  bookingTerms: string;
  cancellationPolicy: string;
  paymentTerms: string;
  depositPercent: number;
  googleSiteVerification: string | null;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  companyName: "WiseAfrica Travel & Tours",
  tagline: "Zanzibar tours & Tanzania safaris",
  phone: null,
  whatsapp: null,
  email: null,
  salesEmail: null,
  address: "Zanzibar, Tanzania",
  mapUrl: null,
  officeHours: null,
  socials: {},
  currency: "USD",
  bookingTerms:
    "Prices shown are indicative starting prices. Your final price is confirmed by WiseAfrica after checking dates, number of guests, accommodation, park fees and transport.",
  cancellationPolicy: "",
  paymentTerms: "",
  depositPercent: 30,
  googleSiteVerification: null,
};

export async function getSettings(): Promise<SiteSettings> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "site")).limit(1);
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<SiteSettings>) ?? {}) };
}

export async function saveSettings(value: Partial<SiteSettings>) {
  const merged = { ...(await getSettings()), ...value };
  await db
    .insert(settings)
    .values({ key: "site", value: merged })
    .onConflictDoUpdate({ target: settings.key, set: { value: merged, updatedAt: new Date() } });
  return merged;
}

// ---------- Editable wording on core pages ----------
export async function getSiteText(): Promise<SiteText> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "site_text")).limit(1);
  return mergeSiteText(row?.value);
}

export async function saveSiteText(value: Partial<SiteText>) {
  await db
    .insert(settings)
    .values({ key: "site_text", value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}

export { and, eq };
