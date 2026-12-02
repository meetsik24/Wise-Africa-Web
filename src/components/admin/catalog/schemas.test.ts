import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  categorySchema,
  copyName,
  copySlugBase,
  diffPriceOptions,
  durationLabelFrom,
  groupDiscountSchema,
  hasPriceChanges,
  moneySchema,
  packageSchema,
  parsePackageForm,
  priceOptionSchema,
  quickPriceSchema,
  statusCheck,
  uniqueSlug,
} from "./schemas";
import { emptyEditorState, toEditorState, toPayload, type PackageForEditor } from "./editor-state";

const baseOption = {
  bookingType: "shared" as const,
  label: "Per person",
  priceAmount: "480",
  currency: "USD" as const,
  priceBasis: "per_person" as const,
  isFromPrice: true,
  minimumGuests: "2",
  maximumGuests: "",
  validFrom: "",
  validTo: "",
  notes: "",
  active: true,
};

const basePackage = {
  kind: "safari" as const,
  name: "  Mikumi National Park Safari ",
  slug: "",
  destination: "Mikumi National Park",
  durationDays: "2",
  durationNights: "1",
  durationLabel: "2 Days / 1 Night",
  status: "draft" as const,
  priceOptions: [baseOption],
};

function fd(payload: unknown, extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set("payload", JSON.stringify(payload));
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

describe("moneySchema", () => {
  const m = moneySchema();
  it("treats empty as Price on Request (null)", () => {
    expect(m.parse("")).toBeNull();
    expect(m.parse("   ")).toBeNull();
    expect(m.parse(null)).toBeNull();
  });
  it("normalises valid amounts", () => {
    expect(m.parse("480")).toBe("480.00");
    expect(m.parse("71.5")).toBe("71.50");
    expect(m.parse("1,200")).toBe("1200.00");
    expect(m.parse(55)).toBe("55.00");
  });
  it("rejects negatives, text and too many decimals", () => {
    expect(m.safeParse("-5").success).toBe(false);
    expect(m.safeParse("abc").success).toBe(false);
    expect(m.safeParse("1.234").success).toBe(false);
    expect(m.safeParse("1e5").success).toBe(false);
  });
});

describe("priceOptionSchema", () => {
  it("parses a shared option", () => {
    const o = priceOptionSchema.parse(baseOption);
    expect(o).toMatchObject({ bookingType: "shared", priceAmount: "480.00", minimumGuests: 2, maximumGuests: null, validFrom: null });
    expect(o.id).toBeUndefined();
  });
  it("accepts a private per-group Price on Request in TZS", () => {
    const o = priceOptionSchema.parse({ ...baseOption, bookingType: "private", priceBasis: "per_group", priceAmount: "", currency: "TZS" });
    expect(o.priceAmount).toBeNull();
    expect(o.currency).toBe("TZS");
  });
  it("rejects unknown currency, max < min and reversed dates", () => {
    expect(priceOptionSchema.safeParse({ ...baseOption, currency: "EUR" }).success).toBe(false);
    const r = priceOptionSchema.safeParse({ ...baseOption, minimumGuests: "4", maximumGuests: "2" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["maximumGuests"]);
    expect(priceOptionSchema.safeParse({ ...baseOption, validFrom: "2027-02-01", validTo: "2027-01-01" }).success).toBe(false);
  });
  it("rejects minimum guests below 1 and invalid dates", () => {
    expect(priceOptionSchema.safeParse({ ...baseOption, minimumGuests: "0" }).success).toBe(false);
    expect(priceOptionSchema.safeParse({ ...baseOption, validFrom: "2027-13-45" }).success).toBe(false);
    expect(priceOptionSchema.safeParse({ ...baseOption, validFrom: "01/02/2027" }).success).toBe(false);
  });
});

describe("packageSchema", () => {
  it("trims, drops blank list rows and empty itinerary days", () => {
    const p = packageSchema.parse({
      ...basePackage,
      inclusions: ["Park fees", "  ", ""],
      exclusions: [" Tips "],
      highlights: [],
      itinerary: [
        { day: "1", title: "Arrive", description: "" },
        { day: "2", title: "", description: "" },
      ],
      transportIncluded: "yes",
      currentWebsitePriceUsd: "480",
    });
    expect(p.name).toBe("Mikumi National Park Safari");
    expect(p.inclusions).toEqual(["Park fees"]);
    expect(p.exclusions).toEqual(["Tips"]);
    expect(p.itinerary).toEqual([{ day: 1, title: "Arrive", description: "" }]);
    expect(p.transportIncluded).toBe(true);
    expect(p.currentWebsitePriceUsd).toBe("480.00");
    expect(p.circuit).toBeNull();
  });
  it("requires a name and a valid kind", () => {
    expect(packageSchema.safeParse({ ...basePackage, name: " " }).success).toBe(false);
    expect(packageSchema.safeParse({ ...basePackage, kind: "cruise" }).success).toBe(false);
  });
  it("rejects bad slugs and duplicate option ids", () => {
    expect(packageSchema.safeParse({ ...basePackage, slug: "Bad Slug!" }).success).toBe(false);
    expect(packageSchema.safeParse({ ...basePackage, slug: "a--b" }).success).toBe(false);
    expect(packageSchema.safeParse({ ...basePackage, slug: "mikumi-2-days" }).success).toBe(true);
    const dup = packageSchema.safeParse({ ...basePackage, priceOptions: [{ ...baseOption, id: 5 }, { ...baseOption, id: 5 }] });
    expect(dup.success).toBe(false);
  });
  it("rejects suggested max below min", () => {
    expect(packageSchema.safeParse({ ...basePackage, suggestedMinUsd: "900", suggestedMaxUsd: "450" }).success).toBe(false);
  });
});

describe("parsePackageForm", () => {
  it("applies the intent to the status and generates a slug", () => {
    const r = parsePackageForm(fd({ ...basePackage, status: "published" }, { intent: "draft" }));
    expect(r.data.status).toBe("draft");
    expect(r.data.slug).toBe("mikumi-national-park-safari");
    expect(r.id).toBeNull();
    const p = parsePackageForm(fd(basePackage, { intent: "publish", id: "12" }));
    expect(p.data.status).toBe("published");
    expect(p.id).toBe(12);
  });
  it("keeps the chosen status on plain save and ignores unknown intents", () => {
    expect(parsePackageForm(fd({ ...basePackage, status: "unavailable" }, { intent: "save" })).data.status).toBe("unavailable");
    expect(parsePackageForm(fd({ ...basePackage, status: "unavailable" }, { intent: "hack" })).data.status).toBe("unavailable");
  });
  it("throws a ZodError for invalid JSON or ids", () => {
    const f = new FormData();
    f.set("payload", "{not json");
    expect(() => parsePackageForm(f)).toThrow(z.ZodError);
    expect(() => parsePackageForm(fd(basePackage, { id: "-1" }))).toThrow(z.ZodError);
  });
});

describe("statusCheck (publish rules)", () => {
  const ok = { name: "X", destination: "Y", durationLabel: "Full day", priceOptions: [priceOptionSchema.parse({ ...baseOption, priceAmount: "50", minimumGuests: "1" })] };
  it("drafts and archived are always allowed", () => {
    expect(statusCheck("draft", { priceOptions: [] }).ok).toBe(true);
    expect(statusCheck("archived", { priceOptions: [] }).ok).toBe(true);
  });
  it("published needs a valid priced option", () => {
    expect(statusCheck("published", ok).ok).toBe(true);
    const por = statusCheck("published", { ...ok, priceOptions: [{ ...ok.priceOptions[0], priceAmount: null }] });
    expect(por.ok).toBe(false);
    expect(por.errors.join(" ")).toMatch(/price option/);
    const expired = statusCheck("published", { ...ok, priceOptions: [{ ...ok.priceOptions[0], validTo: "2020-01-01" }] }, "2026-12-03");
    expect(expired.ok).toBe(false);
  });
  it("unavailable needs basics but not a price", () => {
    expect(statusCheck("unavailable", { ...ok, priceOptions: [] }).ok).toBe(true);
    expect(statusCheck("unavailable", { ...ok, destination: "" }).ok).toBe(false);
  });
});

describe("slug helpers", () => {
  it("uniqueSlug returns the first free variant", () => {
    expect(uniqueSlug("safari-blue", [])).toBe("safari-blue");
    expect(uniqueSlug("safari-blue", ["safari-blue"])).toBe("safari-blue-2");
    expect(uniqueSlug("safari-blue", ["safari-blue", "safari-blue-2", "safari-blue-3"])).toBe("safari-blue-4");
    expect(uniqueSlug("Safari Blue!", [])).toBe("safari-blue");
    expect(uniqueSlug("", [])).toBe("package");
  });
  it("uniqueSlug keeps long slugs within 200 chars", () => {
    const long = "a".repeat(180);
    const s = uniqueSlug(long, [long]);
    expect(s.length).toBeLessThanOrEqual(200);
    expect(s.endsWith("-2")).toBe(true);
  });
  it("copy helpers", () => {
    expect(copyName("Safari Blue")).toBe("Copy of Safari Blue");
    expect(copyName("Copy of Safari Blue")).toBe("Copy of Safari Blue");
    expect(copySlugBase("safari-blue")).toBe("safari-blue-copy");
    expect(copySlugBase("safari-blue-copy-2")).toBe("safari-blue-copy");
    expect(uniqueSlug(copySlugBase("safari-blue"), ["safari-blue-copy"])).toBe("safari-blue-copy-2");
  });
  it("durationLabelFrom", () => {
    expect(durationLabelFrom(2, 1)).toBe("2 Days / 1 Night");
    expect(durationLabelFrom(3, 2)).toBe("3 Days / 2 Nights");
    expect(durationLabelFrom(1, 0)).toBe("Full day");
    expect(durationLabelFrom(null, null)).toBe("");
  });
});

describe("diffPriceOptions (audit)", () => {
  const before = [
    { id: 1, bookingType: "shared", label: "Per person", priceAmount: "55.00", currency: "USD", priceBasis: "per_person", active: true },
    { id: 2, bookingType: "private", label: "Private", priceAmount: null, currency: "USD", priceBasis: "per_group", active: true },
  ];
  it("records old → new amounts per option, additions and removals", () => {
    const d = diffPriceOptions(before, [
      { id: 1, bookingType: "shared", label: "Per person", priceAmount: "60.00", currency: "USD", priceBasis: "per_person", active: true },
      { bookingType: "private", label: "Private 2-6", priceAmount: "300.00", currency: "USD", priceBasis: "per_group", active: true },
    ]);
    expect(d.changed).toEqual([
      { optionId: 1, bookingType: "shared", label: "Per person", changes: { priceAmount: ["55.00", "60.00"] } },
    ]);
    expect(d.removed.map((r) => r.id)).toEqual([2]);
    expect(d.added).toHaveLength(1);
    expect(hasPriceChanges(d)).toBe(true);
  });
  it("ignores formatting-only differences", () => {
    const d = diffPriceOptions(before, [
      { ...before[0], priceAmount: "55" },
      { ...before[1], label: "Private" },
    ]);
    expect(hasPriceChanges(d)).toBe(false);
  });
});

describe("editor state round-trip", () => {
  const pkg: PackageForEditor = {
    kind: "zanzibar_tour",
    name: "Nakupenda Sandbank Tour",
    slug: "nakupenda-sandbank-tour",
    destination: "Nakupenda",
    circuit: null,
    durationDays: null,
    durationNights: null,
    durationLabel: "Half day",
    departurePoint: "Zanzibar",
    transport: null,
    transportIncluded: true,
    accommodation: null,
    pickup: "Stone Town hotels",
    shortDescription: "Sandbank trip",
    description: null,
    highlights: ["Sandbank"],
    itinerary: [{ day: 1, title: "Boat", description: "Sail" }],
    whatToBring: ["Sunscreen"],
    bestTime: null,
    inclusions: ["Boat", "Lunch"],
    exclusions: ["Tips"],
    categories: [{ id: 1 }],
    featured: true,
    status: "published",
    sort: 3,
    internalNotes: null,
    confirmationNotes: null,
    currentWebsitePriceUsd: "55.00",
    suggestedMinUsd: null,
    suggestedMaxUsd: null,
    priceOptions: [
      {
        id: 9,
        bookingType: "shared",
        label: "Per person",
        priceAmount: "71.50",
        currency: "USD",
        priceBasis: "per_person",
        isFromPrice: false,
        minimumGuests: 1,
        maximumGuests: null,
        validFrom: null,
        validTo: null,
        notes: null,
        active: true,
      },
    ],
  };
  it("produces a payload the server schema accepts unchanged", () => {
    const st = toEditorState(pkg);
    expect(st.priceOptions[0].priceAmount).toBe("71.5");
    expect(st.inclusions.map((i) => i.key)).toEqual(["inc-init-0", "inc-init-1"]);
    const parsed = packageSchema.parse(toPayload(st));
    expect(parsed).toMatchObject({
      name: pkg.name,
      slug: pkg.slug,
      transportIncluded: true,
      inclusions: ["Boat", "Lunch"],
      categoryIds: [1],
      status: "published",
      sort: 3,
      currentWebsitePriceUsd: "55.00",
    });
    expect(parsed.priceOptions[0]).toMatchObject({ id: 9, priceAmount: "71.50", isFromPrice: false, minimumGuests: 1 });
  });
  it("empty state is a valid draft once named", () => {
    const st = { ...emptyEditorState("safari"), name: "Test" };
    expect(packageSchema.safeParse(toPayload(st)).success).toBe(true);
  });
});

describe("small schemas", () => {
  it("quickPriceSchema coerces ids and allows Price on Request", () => {
    expect(quickPriceSchema.parse({ packageId: "3", optionId: "7", priceAmount: "" })).toEqual({ packageId: 3, optionId: 7, priceAmount: null });
    expect(quickPriceSchema.safeParse({ packageId: "x", optionId: "7", priceAmount: "1" }).success).toBe(false);
  });
  it("categorySchema", () => {
    expect(categorySchema.parse({ kind: "safari", name: "Budget Safaris", sort: "" })).toMatchObject({ slug: "", sort: 0, removeImage: false });
    expect(categorySchema.safeParse({ kind: "safari", name: "B" }).success).toBe(false);
  });
  it("groupDiscountSchema validates percent range and requires a value", () => {
    const base = { name: "Group of 4", minGuests: "4", discountType: "percent", value: "10", active: "on" };
    expect(groupDiscountSchema.parse(base)).toMatchObject({ value: "10.00", active: true, packageId: null });
    expect(groupDiscountSchema.safeParse({ ...base, value: "150" }).success).toBe(false);
    expect(groupDiscountSchema.safeParse({ ...base, value: "" }).success).toBe(false);
    expect(groupDiscountSchema.safeParse({ ...base, discountType: "amount", value: "150" }).success).toBe(true);
  });
});
