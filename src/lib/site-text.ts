/**
 * Fixed wording on core website pages, editable at /admin/page-text.
 * Defaults live here; only changed values are stored (settings key "site_text").
 * Pure module: safe to import from client components, server code and tests.
 */
export type SiteTextField = {
  label: string;
  value: string;
  /** "lines" = one list item per line. */
  type?: "text" | "area" | "lines";
  hint?: string;
};

const DEPOSIT_HINT = "{deposit} is replaced with the deposit percent from Settings.";

const GROUPS = [
  {
    title: "Home page",
    path: "/",
    fields: {
      "home.eyebrow": { label: "Line above the main heading", value: "Stone Town, Zanzibar" },
      "home.categories.title": { label: "Tour categories: heading", value: "Zanzibar tours" },
      "home.categories.text": {
        label: "Tour categories: text",
        value: "{tours} tours in {groups} groups. Prices are per person in USD.",
        hint: "{tours} and {groups} are replaced with the current totals.",
      },
      "home.tours.title": { label: "Popular tours: heading", value: "Popular day tours" },
      "home.tours.text": { label: "Popular tours: text", type: "area", value: "Shared-tour prices per person. Ask us for a private tour quote." },
      "home.safaris.title": { label: "Safaris: heading", value: "Safaris" },
      "home.safaris.text": {
        label: "Safaris: text",
        type: "area",
        value:
          "By road from Arusha or Dar es Salaam, or a short flight from Zanzibar. Prices are starting prices for two or more guests sharing.",
      },
      "home.services.title": { label: "Services: heading", value: "Transfers & Car Hire" },
      "home.services.text": {
        label: "Services: text",
        type: "area",
        value: "Private airport, hotel and destination transfers plus comfortable vehicles for hire in Zanzibar.",
      },
      "home.why.title": { label: "About band: heading", value: "Who you're booking with" },
      "home.why1.title": { label: "Fact 1: title", value: "An office in Stone Town" },
      "home.why1.text": {
        label: "Fact 1: text",
        type: "area",
        value: "We're at the Old Custom House on Mizingani Road. Drop in, or message us on WhatsApp.",
      },
      "home.why2.title": { label: "Fact 2: title", value: "Prices before you book" },
      "home.why2.text": {
        label: "Fact 2: text",
        type: "area",
        value: "Every tour shows its price. For safaris we confirm the total for your dates and group before asking for payment.",
      },
      "home.why3.title": { label: "Fact 3: title", value: "Shared or private" },
      "home.why3.text": {
        label: "Fact 3: text",
        type: "area",
        value: "Join a shared tour, or ask for a private one with your own vehicle and guide.",
      },
      "home.how.title": { label: "How booking works: heading", value: "How booking works" },
      "home.how.text": { label: "How booking works: text", value: "You don't pay anything until we've confirmed your price." },
      "home.how1.title": { label: "Step 1: title", value: "Send a request" },
      "home.how1.text": {
        label: "Step 1: text",
        type: "area",
        value: "Pick a tour or safari, shared or private, a date and your group size. You get a booking reference straight away.",
      },
      "home.how2.title": { label: "Step 2: title", value: "We confirm the price" },
      "home.how2.text": {
        label: "Step 2: text",
        type: "area",
        value: "We check availability, park and marine fees and transport, then send you the final price by email or WhatsApp.",
      },
      "home.how3.title": { label: "Step 3: title", value: "Pay online" },
      "home.how3.text": {
        label: "Step 3: text",
        type: "area",
        value: "Pay by card or mobile money through a secure link. A {deposit}% deposit holds your booking.",
        hint: DEPOSIT_HINT,
      },
      "home.cta.title": { label: "Closing banner: heading", value: "Not sure which trip to choose?" },
      "home.cta.text": {
        label: "Closing banner: text",
        type: "area",
        value: "Send us your dates, group size and what you'd like to see, and we'll suggest a plan.",
      },
    },
  },
  {
    title: "About page",
    path: "/about",
    fields: {
      "about.request.title": { label: "On-request list: heading", value: "Also on request" },
      "about.request.text": { label: "On-request list: intro", value: "Not everything we arrange is listed here. Ask us about:" },
      "about.request.items": {
        label: "On-request list: items",
        type: "lines",
        hint: "One item per line.",
        value: [
          "Hotels and beach stays in Zanzibar",
          "Airport and ferry transfers",
          "Car hire (Toyota Alphard, Toyota Noah, Volkswagen)",
          "Kilimanjaro and Mount Meru treks",
          "Group, school and corporate trips",
          "Honeymoon itineraries",
          "Multi-day trips that combine a safari with the island",
        ].join("\n"),
      },
      "about.contact.title": { label: "Contact box: heading", value: "Visit or contact us" },
    },
  },
  {
    title: "Contact page",
    path: "/contact",
    fields: {
      "contact.form.title": { label: "Form heading", value: "Send us a message" },
      "contact.note": {
        label: "Note under the contact details",
        type: "area",
        value: "Already sent a booking request? Please include your booking reference (WA-…) in your message.",
      },
    },
  },
  {
    title: "Zanzibar Tours page",
    path: "/zanzibar-tours",
    fields: {
      "zanzibar.eyebrow": { label: "Line above the main heading", value: "Karibu Zanzibar" },
      "zanzibar.notice": {
        label: "Price notice",
        type: "area",
        value:
          "Listed prices are per person in USD for shared tours. Private tours are Price on Request: we send a separate quotation. Prices are indicative; WiseAfrica confirms your final price before payment.",
      },
    },
  },
  {
    title: "Safaris, Services, Destinations and Blog pages",
    path: "/safaris",
    fields: {
      "safaris.eyebrow": { label: "Safaris: line above the main heading", value: "Tanzania wildlife" },
      "services.eyebrow": { label: "Services: line above the main heading", value: "WiseAfrica Services" },
      "destinations.eyebrow": { label: "Destinations: line above the main heading", value: "Where we travel" },
      "blog.eyebrow": { label: "Blog: line above the main heading", value: "WiseAfrica Journal" },
    },
  },
  {
    title: "Booking page",
    path: "/book",
    fields: {
      "book.how.title": { label: "Steps: heading", value: "How booking works" },
      "book.how1.title": { label: "Step 1: bold text", value: "1. Send your request." },
      "book.how1.text": { label: "Step 1: text", value: "You get a booking reference straight away." },
      "book.how2.title": { label: "Step 2: bold text", value: "2. We confirm your final price" },
      "book.how2.text": { label: "Step 2: text", value: "after checking dates, guests, fees and transport." },
      "book.how3.title": { label: "Step 3: bold text", value: "3. Pay securely" },
      "book.how3.text": {
        label: "Step 3: text",
        value: "by card or mobile money. A {deposit}% deposit secures your booking.",
        hint: DEPOSIT_HINT,
      },
    },
  },
  {
    title: "Terms page",
    path: "/terms",
    fields: {
      "terms.booking.items": {
        label: "Booking terms: bullet points",
        type: "lines",
        hint: "One point per line. The main terms are in Settings.",
        value: [
          "Sending a booking request through this website is not a confirmed booking and no payment is taken at that point.",
          "Shared and private tours are priced separately. Private tours and safaris may be Price on Request, in which case we send a quotation for your group.",
          "Group discounts, where offered, are applied to your quotation and do not change the listed prices.",
        ].join("\n"),
      },
      "terms.payment.items": {
        label: "Payment terms: bullet points",
        type: "lines",
        hint: "One point per line.",
        value: "Payments are made through a secure payment link sent by our team after your final price is confirmed.",
      },
    },
  },
] as const satisfies readonly { title: string; path: string; fields: Record<string, SiteTextField> }[];

type KeysOf<T> = T extends { fields: infer F } ? keyof F & string : never;
export type SiteTextKey = KeysOf<(typeof GROUPS)[number]>;
export type SiteText = Record<SiteTextKey, string>;

export const SITE_TEXT_GROUPS: { title: string; path: string; fields: [SiteTextKey, SiteTextField][] }[] = GROUPS.map((g) => ({
  title: g.title,
  path: g.path,
  fields: Object.entries(g.fields) as [SiteTextKey, SiteTextField][],
}));

const ALL_FIELDS = SITE_TEXT_GROUPS.flatMap((g) => g.fields);
export const SITE_TEXT_DEFAULTS = Object.fromEntries(ALL_FIELDS.map(([k, f]) => [k, f.value])) as SiteText;

export const SITE_TEXT_MAX = 4000;

/** Stored overrides on top of the defaults; unknown keys and blanks are ignored. */
export function mergeSiteText(stored: unknown): SiteText {
  const out = { ...SITE_TEXT_DEFAULTS };
  if (stored && typeof stored === "object") {
    for (const key of Object.keys(out) as SiteTextKey[]) {
      const v = (stored as Record<string, unknown>)[key];
      if (typeof v === "string" && v.trim()) out[key] = v;
    }
  }
  return out;
}

/** Keep only values that differ from the default. A blank value means "use the default". */
export function siteTextOverrides(get: (key: SiteTextKey) => unknown): Partial<SiteText> {
  const out: Partial<SiteText> = {};
  for (const key of Object.keys(SITE_TEXT_DEFAULTS) as SiteTextKey[]) {
    const raw = get(key);
    const v = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";
    if (v && v !== SITE_TEXT_DEFAULTS[key]) out[key] = v;
  }
  return out;
}

/** Replace {name} placeholders. Unknown placeholders are left as typed. */
export function fillText(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
