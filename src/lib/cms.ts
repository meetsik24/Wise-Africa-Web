/**
 * Pure CMS, Services, Redirects, and SEO helpers + Zod validation schemas.
 * Safe to import from client components, server actions, and unit tests.
 */
import { z } from "zod";
import { moneySchema, slugSchema } from "@/components/admin/catalog/schemas";

export const CONTENT_KINDS = ["blog", "destination", "landing", "site_page"] as const;
export const CONTENT_STATUSES = ["draft", "published", "archived"] as const;

export type ContentKindValue = (typeof CONTENT_KINDS)[number];
export type ContentStatusValue = (typeof CONTENT_STATUSES)[number];

export const CONTENT_KIND_LABEL: Record<ContentKindValue, string> = {
  blog: "Blog Post",
  destination: "Destination Page",
  landing: "Landing Page",
  site_page: "Core Website Page",
};

export const CONTENT_STATUS_LABEL: Record<ContentStatusValue, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

/** Slugs reserved for built-in routes so custom landing pages cannot shadow them. */
export const RESERVED_LANDING_SLUGS = new Set([
  "admin",
  "api",
  "about",
  "blog",
  "book",
  "contact",
  "destinations",
  "pay",
  "robots.txt",
  "safaris",
  "services",
  "sitemap.xml",
  "terms",
  "tours",
  "zanzibar-tours",
]);

/** Editable core website pages (kind = "site_page"). */
export const CORE_SITE_PAGES = [
  { slug: "home", path: "/", label: "Home Page" },
  { slug: "zanzibar-tours", path: "/zanzibar-tours", label: "Zanzibar Tours Page" },
  { slug: "safaris", path: "/safaris", label: "Tanzania Safaris Page" },
  { slug: "services", path: "/services", label: "Services Page (Transfer & Car Hire)" },
  { slug: "destinations", path: "/destinations", label: "Destinations Hub Page" },
  { slug: "blog", path: "/blog", label: "Blog Index Page" },
  { slug: "about", path: "/about", label: "About Us Page" },
  { slug: "contact", path: "/contact", label: "Contact Us Page" },
  { slug: "book", path: "/book", label: "Booking Page" },
  { slug: "terms", path: "/terms", label: "Terms & Cancellation Page" },
] as const;

export type CoreSitePageSlug = (typeof CORE_SITE_PAGES)[number]["slug"];

export function contentPublicPath(kind: ContentKindValue, slug: string): string {
  switch (kind) {
    case "blog":
      return `/blog/${slug}`;
    case "destination":
      return `/destinations/${slug}`;
    case "landing":
      return `/${slug}`;
    case "site_page": {
      const found = CORE_SITE_PAGES.find((p) => p.slug === slug);
      return found ? found.path : `/${slug}`;
    }
  }
}

export function servicePublicPath(slug: string): string {
  return `/services/${slug}`;
}

/**
 * Prevents doubled brand suffixes (e.g. "... | WiseAfrica | WiseAfrica Travel & Tours")
 * when an editor's custom metaTitle already mentions WiseAfrica.
 */
export function resolveMetaTitle(custom: string | null | undefined, fallback: string): string | { absolute: string } {
  const title = custom?.trim() || fallback;
  return /wiseafrica/i.test(title) ? { absolute: title } : title;
}

/** Normalize a URL path for redirect matching: leading `/`, lowercase, no trailing slash (except `/`), no query/hash. */
export function normalizePath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const withoutOrigin = trimmed.replace(/^https?:\/\/[^/]+/i, "");
  const withoutQuery = withoutOrigin.split(/[?#]/)[0] ?? "";
  let p = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p.toLowerCase();
}

const optText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .pipe(z.string().max(max, `Must be ${max} characters or fewer.`))
    .transform((v) => (v === "" ? null : v));

const optInt = (min: number, max: number, label: string) =>
  z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
      const n = typeof v === "number" ? v : Number(v.trim());
      if (!Number.isInteger(n) || n < min || n > max) {
        ctx.addIssue({ code: "custom", message: `${label} must be a whole number between ${min} and ${max}.` });
        return z.NEVER;
      }
      return n;
    });

const boolish = z
  .union([z.boolean(), z.string(), z.null()])
  .optional()
  .transform((v) => v === true || v === "true" || v === "on" || v === "1");

/** Parse newline-separated strings into a clean array. */
export function linesToArray(raw: string | null | undefined, maxItems = 40, maxLen = 200): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

export const serviceSchema = z.object({
  id: z.coerce.number().int().positive().optional().nullable(),
  name: z.string().trim().min(2, "Service name is required.").max(200),
  slug: slugSchema.default(""),
  heading: optText(200),
  shortDescription: optText(600),
  description: optText(100000),
  priceAmount: moneySchema("Price"),
  currency: z.enum(["USD", "TZS"]).default("USD"),
  priceUnit: z.string().trim().min(1, "Price unit is required.").max(80).default("per service"),
  vehicleOptionsText: z.string().max(4000).optional().default(""),
  highlightsText: z.string().max(6000).optional().default(""),
  imageAlt: optText(255),
  metaTitle: optText(160),
  metaDescription: optText(320),
  status: z.enum(CONTENT_STATUSES).default("published"),
  featured: boolish,
  sort: optInt(-9999, 9999, "Sort order").transform((v) => v ?? 0),
  removeImage: boolish,
});

export const contentPageSchema = z
  .object({
    id: z.coerce.number().int().positive().optional().nullable(),
    kind: z.enum(CONTENT_KINDS),
    title: z.string().trim().min(2, "Title is required.").max(200),
    slug: slugSchema.default(""),
    heading: optText(200),
    excerpt: optText(1000),
    body: optText(100000),
    heroImageAlt: optText(255),
    metaTitle: optText(160),
    metaDescription: optText(320),
    ogImageUrl: optText(500),
    authorName: optText(120),
    destinationMatch: optText(160),
    status: z.enum(CONTENT_STATUSES).default("draft"),
    sort: optInt(-9999, 9999, "Sort order").transform((v) => v ?? 0),
    removeImage: boolish,
  })
  .superRefine((d, ctx) => {
    if (d.kind === "landing" && d.slug && RESERVED_LANDING_SLUGS.has(d.slug)) {
      ctx.addIssue({
        code: "custom",
        path: ["slug"],
        message: `"${d.slug}" is reserved for a built-in route. Choose another slug.`,
      });
    }
    if (d.kind === "site_page" && d.slug && !CORE_SITE_PAGES.some((p) => p.slug === d.slug)) {
      ctx.addIssue({
        code: "custom",
        path: ["slug"],
        message: "Unknown core page key.",
      });
    }
  });

export const redirectSchema = z
  .object({
    id: z.coerce.number().int().positive().optional().nullable(),
    fromPath: z.string().trim().min(1, "Source path is required.").max(300),
    toPath: z.string().trim().min(1, "Destination path is required.").max(300),
    statusCode: z.coerce
      .number()
      .int()
      .refine((n) => n === 301 || n === 302, "Status code must be 301 or 302.")
      .default(301),
    active: boolish,
    note: optText(300),
  })
  .transform((d) => ({
    ...d,
    fromPath: normalizePath(d.fromPath),
    toPath: /^https?:\/\//i.test(d.toPath) ? d.toPath.trim() : normalizePath(d.toPath),
  }))
  .superRefine((d, ctx) => {
    if (!d.fromPath || d.fromPath === "/" || d.fromPath.startsWith("/admin") || d.fromPath.startsWith("/api")) {
      ctx.addIssue({ code: "custom", path: ["fromPath"], message: "Enter a public path such as /tours/old-slug." });
    }
    if (!d.toPath) {
      ctx.addIssue({ code: "custom", path: ["toPath"], message: "Enter a valid destination path or https:// URL." });
    }
    if (d.fromPath === d.toPath) {
      ctx.addIssue({ code: "custom", path: ["toPath"], message: "Source and destination paths cannot be the same." });
    }
  });

/** Extract the token if the user pasted either the raw code or the full Google <meta ... content="TOKEN"> tag. */
export function parseGoogleVerificationToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const metaMatch = trimmed.match(/content=["']([^"']+)["']/i);
  const token = (metaMatch ? metaMatch[1] : trimmed).trim();
  if (!token || token.length > 200 || !/^[A-Za-z0-9._-]+$/.test(token)) return null;
  return token;
}

export const seoSettingsSchema = z.object({
  googleSiteVerification: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default("")
    .transform((v, ctx) => {
      if (!v) return null;
      const parsed = parseGoogleVerificationToken(v);
      if (!parsed) {
        ctx.addIssue({
          code: "custom",
          message: "Paste the Google verification token or the full <meta name=\"google-site-verification\" content=\"...\"> tag.",
        });
        return z.NEVER;
      }
      return parsed;
    }),
});
