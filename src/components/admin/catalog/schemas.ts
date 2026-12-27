/**
 * Catalog (packages / price options / categories / group discounts) validation.
 * Pure module (no DB, no server-only) so it can be unit tested and shared with client components.
 */
import { z } from "zod";
import { canPublish, type PriceOptionLike } from "@/lib/pricing";
import { slugify } from "@/lib/format";

export const PACKAGE_KINDS = ["safari", "zanzibar_tour"] as const;
export const PACKAGE_STATUSES = ["draft", "published", "unavailable", "archived"] as const;
export const CURRENCIES = ["USD", "TZS"] as const;
export const DEPARTURE_PRESETS = ["Zanzibar", "Dar es Salaam", "Arusha"] as const;
export const CIRCUIT_PRESETS = ["Northern", "Southern", "Western", "Southern (coastal)", "Zanzibar"] as const;

export type PackageKind = (typeof PACKAGE_KINDS)[number];
export type PackageStatusValue = (typeof PACKAGE_STATUSES)[number];

export const KIND_LABEL: Record<PackageKind, string> = {
  safari: "Safari",
  zanzibar_tour: "Zanzibar tour",
};
export const STATUS_LABEL: Record<PackageStatusValue, string> = {
  draft: "Draft",
  published: "Published",
  unavailable: "Unavailable",
  archived: "Archived",
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- primitive helpers ----------

/** Trimmed optional text: "" → null. */
const optText = (max: number) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim() : ""))
    .pipe(z.string().max(max, `Must be ${max} characters or fewer.`))
    .transform((v) => (v === "" ? null : v));

/** Optional integer from string/number: "" → null. */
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

/**
 * Money amount: "" / null → null (Price on Request), else a non-negative number with ≤ 2 decimals.
 * Returned as a normalised string ("480" → "480.00") ready for a numeric column.
 */
export const moneySchema = (label = "Amount") =>
  z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined) return null;
      const s = String(v).trim().replace(/,/g, "");
      if (s === "") return null;
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(s)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a positive number with at most 2 decimals.` });
        return z.NEVER;
      }
      return Number(s).toFixed(2);
    });

const optDate = (label: string) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((v, ctx) => {
      const s = (v ?? "").trim();
      if (s === "") return null;
      if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s + "T00:00:00Z"))) {
        ctx.addIssue({ code: "custom", message: `${label} must be a valid date (YYYY-MM-DD).` });
        return z.NEVER;
      }
      return s;
    });

const boolish = z
  .union([z.boolean(), z.string(), z.null()])
  .optional()
  .transform((v) => v === true || v === "true" || v === "on" || v === "1");

/** List of non-empty trimmed strings (blank rows are dropped). */
const stringList = (maxItems: number, maxLen: number, label: string) =>
  z
    .array(z.string())
    .default([])
    .transform((arr) => arr.map((s) => s.trim()).filter(Boolean))
    .pipe(
      z
        .array(z.string().max(maxLen, `${label}: each item must be ${maxLen} characters or fewer.`))
        .max(maxItems, `${label}: at most ${maxItems} items.`),
    );

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, "Slug must be 200 characters or fewer.")
  .refine((s) => s === "" || SLUG_RE.test(s), "Slug may only contain lowercase letters, numbers and single hyphens.");

// ---------- price options ----------

export const priceOptionSchema = z
  .object({
    id: z
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? undefined),
    bookingType: z.enum(["shared", "private"]),
    label: optText(160),
    priceAmount: moneySchema("Price"),
    currency: z.enum(CURRENCIES).default("USD"),
    priceBasis: z.enum(["per_person", "per_group"]).default("per_person"),
    isFromPrice: boolish,
    minimumGuests: optInt(1, 999, "Minimum guests").transform((v) => v ?? 1),
    maximumGuests: optInt(1, 999, "Maximum guests"),
    validFrom: optDate("Valid from"),
    validTo: optDate("Valid to"),
    notes: optText(2000),
    active: boolish,
  })
  .superRefine((o, ctx) => {
    if (o.maximumGuests != null && o.maximumGuests < o.minimumGuests)
      ctx.addIssue({ code: "custom", path: ["maximumGuests"], message: "Maximum guests cannot be less than minimum guests." });
    if (o.validFrom && o.validTo && o.validTo < o.validFrom)
      ctx.addIssue({ code: "custom", path: ["validTo"], message: "'Valid to' is before 'valid from'." });
  });
export type PriceOptionInput = z.input<typeof priceOptionSchema>;
export type PriceOptionData = z.output<typeof priceOptionSchema>;

// ---------- package ----------

export const itineraryDaySchema = z.object({
  day: optInt(1, 365, "Itinerary day").transform((v) => v ?? 1),
  title: z.string().trim().max(200, "Itinerary title must be 200 characters or fewer."),
  description: z.string().trim().max(5000, "Itinerary description must be 5000 characters or fewer."),
});

export const packageSchema = z
  .object({
    kind: z.enum(PACKAGE_KINDS, { message: "Choose safari or Zanzibar tour." }),
    name: z.string().trim().min(2, "Name is required.").max(200, "Name must be 200 characters or fewer."),
    slug: slugSchema.default(""),
    destination: optText(200),
    circuit: optText(80),
    durationDays: optInt(0, 60, "Duration days"),
    durationNights: optInt(0, 60, "Duration nights"),
    durationLabel: optText(120),
    departurePoint: optText(160),
    transport: optText(2000),
    /** "yes" | "no" | "" (unspecified) */
    transportIncluded: z
      .union([z.boolean(), z.enum(["yes", "no", ""]), z.null()])
      .optional()
      .transform((v) => (v === true || v === "yes" ? true : v === false || v === "no" ? false : null)),
    accommodation: optText(2000),
    pickup: optText(2000),
    shortDescription: optText(600),
    description: optText(100000),
    highlights: stringList(40, 300, "Highlights"),
    itinerary: z
      .array(itineraryDaySchema)
      .max(60, "At most 60 itinerary days.")
      .default([])
      .transform((days) => days.filter((d) => d.title || d.description)),
    whatToBring: stringList(40, 200, "What to bring"),
    bestTime: optText(1000),
    inclusions: stringList(60, 300, "Inclusions"),
    exclusions: stringList(60, 300, "Exclusions"),
    categoryIds: z.array(z.number().int().positive()).max(30).default([]),
    featured: boolish,
    status: z.enum(PACKAGE_STATUSES).default("draft"),
    sort: optInt(-9999, 9999, "Sort order").transform((v) => v ?? 0),
    internalNotes: optText(5000),
    confirmationNotes: optText(5000),
    heading: optText(200),
    metaTitle: optText(160),
    metaDescription: optText(320),
    ogImageUrl: optText(500),
    currentWebsitePriceUsd: moneySchema("Current website price"),
    suggestedMinUsd: moneySchema("Suggested minimum"),
    suggestedMaxUsd: moneySchema("Suggested maximum"),
    priceOptions: z.array(priceOptionSchema).max(30, "At most 30 price options.").default([]),
  })
  .superRefine((p, ctx) => {
    if (p.suggestedMinUsd && p.suggestedMaxUsd && Number(p.suggestedMaxUsd) < Number(p.suggestedMinUsd))
      ctx.addIssue({ code: "custom", path: ["suggestedMaxUsd"], message: "Suggested maximum is below the suggested minimum." });
    const ids = p.priceOptions.map((o) => o.id).filter((x): x is number => !!x);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: "custom", path: ["priceOptions"], message: "Duplicate price option ids." });
  });
export type PackageInput = z.input<typeof packageSchema>;
export type PackageData = z.output<typeof packageSchema>;

export const SAVE_INTENTS = ["draft", "save", "publish"] as const;
export type SaveIntent = (typeof SAVE_INTENTS)[number];

/** Parse the package editor submission (JSON payload + submit intent) and apply the intent to the status. */
export function parsePackageForm(fd: FormData): { data: PackageData; intent: SaveIntent; id: number | null } {
  const raw = fd.get("payload");
  if (typeof raw !== "string" || raw.length > 500_000) throw new z.ZodError([{ code: "custom", path: [], message: "Invalid form payload.", input: raw }]);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new z.ZodError([{ code: "custom", path: [], message: "Invalid form payload.", input: raw }]);
  }
  const intent = z.enum(SAVE_INTENTS).catch("save").parse(fd.get("intent"));
  const idRaw = fd.get("id");
  const id = idRaw ? z.coerce.number().int().positive().parse(idRaw) : null;
  const data = packageSchema.parse(json);
  if (intent === "draft") data.status = "draft";
  if (intent === "publish") data.status = "published";
  if (!data.slug) data.slug = slugify(data.name);
  return { data, intent, id };
}

/** Publish rules (brief s.8) for a given status. Published → full canPublish; unavailable → basics only. */
export function statusCheck(
  status: PackageStatusValue,
  p: { name?: string | null; destination?: string | null; durationLabel?: string | null; durationDays?: number | null; priceOptions: PriceOptionLike[] },
  today?: string,
): { ok: boolean; errors: string[] } {
  if (status === "published") return canPublish(p, today);
  if (status === "unavailable") {
    const r = canPublish({ ...p, priceOptions: [] }, today);
    const errors = r.errors.filter((e) => !e.startsWith("At least one active"));
    return { ok: errors.length === 0, errors };
  }
  return { ok: true, errors: [] };
}

// ---------- slugs / duplicates ----------

/** First free slug: base, base-2, base-3… (max length kept ≤ 200). */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  const clean = slugify(base) || "package";
  if (!set.has(clean)) return clean;
  for (let i = 2; i < 10_000; i++) {
    const suffix = `-${i}`;
    const candidate = clean.slice(0, 200 - suffix.length).replace(/-+$/, "") + suffix;
    if (!set.has(candidate)) return candidate;
  }
  return `${clean.slice(0, 180)}-${Date.now()}`;
}

/** "Copy of X" (never "Copy of Copy of X"), capped at 200 chars. */
export function copyName(name: string): string {
  const base = name.replace(/^(Copy of )+/i, "");
  return `Copy of ${base}`.slice(0, 200);
}

/** Slug base for a duplicate: "<slug>-copy". */
export function copySlugBase(slug: string): string {
  return `${slug.replace(/-copy(-\d+)?$/, "")}-copy`;
}

/** Suggested duration label from days/nights: "2 Days / 1 Night". */
export function durationLabelFrom(days: number | null | undefined, nights: number | null | undefined): string {
  if (!days) return "";
  const d = `${days} Day${days === 1 ? "" : "s"}`;
  if (nights == null || nights === 0) return days === 1 ? "Full day" : d;
  return `${d} / ${nights} Night${nights === 1 ? "" : "s"}`;
}

// ---------- quick price change ----------

export const quickPriceSchema = z.object({
  packageId: z.coerce.number().int().positive(),
  optionId: z.coerce.number().int().positive(),
  priceAmount: moneySchema("Price"),
});

export const statusChangeSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(PACKAGE_STATUSES),
});

export const idSchema = z.object({ id: z.coerce.number().int().positive() });

// ---------- images ----------

export const imageMetaSchema = z.object({
  packageId: z.coerce.number().int().positive(),
  imageId: z.coerce.number().int().positive(),
});
export const imageAltSchema = imageMetaSchema.extend({ alt: optText(255) });
export const imageMoveSchema = imageMetaSchema.extend({ direction: z.enum(["up", "down"]) });

// ---------- categories ----------

export const categorySchema = z.object({
  id: z.coerce.number().int().positive().optional().nullable(),
  kind: z.enum(PACKAGE_KINDS, { message: "Choose a kind." }),
  name: z.string().trim().min(2, "Name is required.").max(160),
  slug: slugSchema.default(""),
  description: optText(2000),
  imageAlt: optText(255),
  heading: optText(200),
  metaTitle: optText(160),
  metaDescription: optText(320),
  sort: optInt(-9999, 9999, "Sort").transform((v) => v ?? 0),
  removeImage: boolish,
});

export const groupDiscountSchema = z
  .object({
    id: z.coerce.number().int().positive().optional().nullable(),
    name: z.string().trim().min(2, "Name is required.").max(160),
    packageId: optInt(1, 2_147_483_647, "Package"),
    minGuests: optInt(2, 999, "Minimum guests").transform((v) => v ?? 4),
    discountType: z.enum(["percent", "amount"]),
    value: moneySchema("Discount"),
    active: boolish,
    notes: optText(2000),
  })
  .superRefine((d, ctx) => {
    if (d.value == null) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter the discount value." });
    else if (d.discountType === "percent" && (Number(d.value) <= 0 || Number(d.value) > 100))
      ctx.addIssue({ code: "custom", path: ["value"], message: "Percent must be between 0 and 100." });
    else if (Number(d.value) <= 0) ctx.addIssue({ code: "custom", path: ["value"], message: "Discount must be above 0." });
  });

/** Convert FormData to a plain object (single values; repeated keys → last wins). */
export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) out[k] = v;
  return out;
}

// ---------- price option diffs (audit) ----------

const PRICE_FIELDS = [
  "bookingType",
  "label",
  "priceAmount",
  "currency",
  "priceBasis",
  "isFromPrice",
  "minimumGuests",
  "maximumGuests",
  "validFrom",
  "validTo",
  "notes",
  "active",
] as const;

type ComparableOption = { id: number } & Partial<Record<(typeof PRICE_FIELDS)[number], unknown>>;

function norm(field: string, v: unknown): unknown {
  if (v === undefined || v === "") return null;
  if (field === "priceAmount" && v !== null) return Number(v).toFixed(2);
  return v;
}

export interface PriceChangeSet {
  added: Record<string, unknown>[];
  removed: Record<string, unknown>[];
  changed: { optionId: number; bookingType: unknown; label: unknown; changes: Record<string, [unknown, unknown]> }[];
}

/** Per-option diff for the audit log: old→new for every changed field (amount changes included). */
export function diffPriceOptions(
  before: ComparableOption[],
  after: (Omit<Partial<ComparableOption>, "id"> & { id?: number | null })[],
): PriceChangeSet {
  const out: PriceChangeSet = { added: [], removed: [], changed: [] };
  const afterIds = new Set(after.map((o) => o.id).filter(Boolean));
  const pick = (o: Omit<Partial<ComparableOption>, "id">) =>
    Object.fromEntries(PRICE_FIELDS.map((f) => [f, norm(f, o[f])]));
  for (const b of before) if (!afterIds.has(b.id)) out.removed.push({ id: b.id, ...pick(b) });
  for (const a of after) {
    if (!a.id) {
      out.added.push(pick(a));
      continue;
    }
    const b = before.find((x) => x.id === a.id);
    if (!b) continue;
    const changes: Record<string, [unknown, unknown]> = {};
    for (const f of PRICE_FIELDS) {
      const ov = norm(f, b[f]);
      const nv = norm(f, a[f]);
      if (JSON.stringify(ov) !== JSON.stringify(nv)) changes[f] = [ov, nv];
    }
    if (Object.keys(changes).length) out.changed.push({ optionId: a.id, bookingType: a.bookingType ?? b.bookingType, label: a.label ?? b.label ?? null, changes });
  }
  return out;
}

export function hasPriceChanges(c: PriceChangeSet): boolean {
  return c.added.length + c.removed.length + c.changed.length > 0;
}
