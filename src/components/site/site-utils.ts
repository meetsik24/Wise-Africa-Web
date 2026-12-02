/** Small helpers shared by the public site (no DB access). */

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** "Arusha (fly-in from Zanzibar …)" → "Arusha". Used for the safari departure filter. */
export function departureBase(point: string | null | undefined): string | null {
  if (!point) return null;
  const base = point.split("(")[0].trim();
  return base || null;
}

/** Turn a departure base into a URL-safe value and back. */
export function departureSlug(base: string): string {
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Safe JSON for <script type="application/ld+json">. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function truncate(text: string | null | undefined, max = 160): string {
  if (!text) return "";
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Cookie that lets the booking confirmation page show the details of the request just submitted (and nothing else). */
export const LAST_BOOKING_COOKIE = "wa_last_booking";

export const SOCIAL_LABEL: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  tripadvisor: "Tripadvisor",
  x: "X",
};
export const socialLabel = (k: string) => SOCIAL_LABEL[k] ?? k.charAt(0).toUpperCase() + k.slice(1);
