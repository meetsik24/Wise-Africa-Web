/**
 * Price display rules — Safari brief sections 7 & 8, Zanzibar brief section C.
 * Pure functions (no DB) so they can run on server and client and be unit tested.
 */

export type BookingType = "shared" | "private";
export type PriceBasis = "per_person" | "per_group";

export interface PriceOptionLike {
  id?: number;
  bookingType: BookingType;
  label?: string | null;
  priceAmount: string | number | null; // null => Price on Request
  currency: string;
  priceBasis: PriceBasis;
  isFromPrice?: boolean;
  minimumGuests: number;
  maximumGuests?: number | null;
  validFrom?: string | null; // YYYY-MM-DD
  validTo?: string | null;
  active?: boolean;
}

export interface PublishablePackageLike {
  name?: string | null;
  destination?: string | null;
  durationLabel?: string | null;
  durationDays?: number | null;
  kind?: "safari" | "zanzibar_tour";
  priceOptions: PriceOptionLike[];
}

export function toNumber(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function formatMoney(amount: number | string | null | undefined, currency = "USD"): string {
  const n = toNumber(amount);
  if (n === null) return "";
  const hasCents = Math.round(n * 100) % 100 !== 0;
  return `${currency} ${n.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Today's date as YYYY-MM-DD in Tanzania (EAT, UTC+3). */
export function todayISO(now: Date = new Date()): string {
  const eat = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return eat.toISOString().slice(0, 10);
}

/** Option is active and today falls within valid_from..valid_to (inclusive, both optional). */
export function isOptionValid(o: PriceOptionLike, today: string = todayISO()): boolean {
  if (o.active === false) return false;
  if (o.validFrom && today < o.validFrom) return false;
  if (o.validTo && today > o.validTo) return false;
  return true;
}

/** Valid AND has a positive price (Price on Request options are valid but not "priced"). */
export function isPricedOption(o: PriceOptionLike, today?: string): boolean {
  const n = toNumber(o.priceAmount);
  return isOptionValid(o, today) && n !== null && n > 0;
}

export interface PriceDisplay {
  bookingType: BookingType;
  heading: string; // "Shared tour" / "Private tour"
  priceText: string; // "From USD 480 per person" | "Price on Request" | "USD 900 for the group"
  guestsText: string | null; // "Minimum 2 guests" | "2–6 guests"
  basisText: string | null; // "per person" | "price for the group"
  amount: number | null;
  currency: string;
  priceOnRequest: boolean;
  optionId?: number;
}

export function guestsText(o: PriceOptionLike): string | null {
  const min = o.minimumGuests ?? 1;
  const max = o.maximumGuests ?? null;
  if (max && max > 0) {
    if (min > 1) return `${min}–${max} guests`;
    return `Up to ${max} guests`;
  }
  if (min > 1) return `Minimum ${min} guests`;
  return null;
}

export function formatPriceOption(o: PriceOptionLike): PriceDisplay {
  const amount = toNumber(o.priceAmount);
  const heading = o.label?.trim() || (o.bookingType === "shared" ? "Shared tour" : "Private tour");
  const base = {
    bookingType: o.bookingType,
    heading,
    currency: o.currency || "USD",
    optionId: o.id,
  };
  if (amount === null || amount <= 0) {
    return {
      ...base,
      priceText: "Price on Request",
      guestsText: guestsText(o),
      basisText: o.bookingType === "private" ? "Private tour quotation" : null,
      amount: null,
      priceOnRequest: true,
    };
  }
  const money = formatMoney(amount, base.currency);
  const from = o.isFromPrice === false ? "" : "From ";
  const basisText = o.priceBasis === "per_group" ? "price for the group" : "per person";
  const priceText =
    o.priceBasis === "per_group" ? `${from}${money} for the group` : `${from}${money} per person`;
  return {
    ...base,
    priceText,
    guestsText: guestsText(o),
    basisText,
    amount,
    priceOnRequest: false,
  };
}

/**
 * Display prices for a package, following brief section 8:
 * - shared and private are returned separately and never mixed
 * - only currently valid options are shown
 * - if no private option exists for a Zanzibar tour, callers may show "Private tour: Price on Request"
 * Returns the lowest-priced valid option per booking type (price-on-request only if no priced one).
 */
export function getDisplayPrices(
  options: PriceOptionLike[],
  today: string = todayISO(),
): { shared: PriceDisplay | null; private: PriceDisplay | null } {
  const pick = (type: BookingType): PriceDisplay | null => {
    const valid = options.filter((o) => o.bookingType === type && isOptionValid(o, today));
    if (valid.length === 0) return null;
    const priced = valid
      .filter((o) => (toNumber(o.priceAmount) ?? 0) > 0)
      .sort((a, b) => toNumber(a.priceAmount)! - toNumber(b.priceAmount)!);
    // Prefer per-person options for the headline so group prices aren't compared to per-person prices
    const perPerson = priced.filter((o) => o.priceBasis === "per_person");
    const chosen = perPerson[0] ?? priced[0] ?? valid[0];
    return formatPriceOption(chosen);
  };
  return { shared: pick("shared"), private: pick("private") };
}

/** Short headline for cards: "From USD 480 per person" or "Price on Request". */
export function headlinePrice(options: PriceOptionLike[], today?: string): PriceDisplay | null {
  const { shared, private: priv } = getDisplayPrices(options, today);
  if (shared && !shared.priceOnRequest) return shared;
  if (priv && !priv.priceOnRequest) return priv;
  return shared ?? priv;
}

/**
 * Server-side estimate for a booking request. Never trust client totals.
 * Returns null when the option is price-on-request or invalid.
 */
export function estimateTotal(o: PriceOptionLike, guests: number, today?: string): number | null {
  if (!isPricedOption(o, today)) return null;
  const amount = toNumber(o.priceAmount)!;
  if (o.priceBasis === "per_group") return round2(amount);
  const billable = Math.max(guests, o.minimumGuests ?? 1);
  return round2(amount * billable);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface PublishCheck {
  ok: boolean;
  errors: string[];
}

/** Brief section 8: never publish without name, destination, duration and at least one valid price. */
export function canPublish(p: PublishablePackageLike, today?: string): PublishCheck {
  const errors: string[] = [];
  if (!p.name?.trim()) errors.push("Name is required.");
  if (!p.destination?.trim()) errors.push("Destination / park is required.");
  if (!p.durationLabel?.trim() && !p.durationDays) errors.push("Duration is required.");
  if (!p.priceOptions.some((o) => isPricedOption(o, today))) {
    errors.push("At least one active, currently valid price option with an amount is required.");
  }
  for (const o of p.priceOptions) {
    if (o.minimumGuests < 1) errors.push("Minimum guests must be at least 1.");
    if (o.maximumGuests != null && o.maximumGuests < o.minimumGuests)
      errors.push("Maximum guests cannot be less than minimum guests.");
    if (o.validFrom && o.validTo && o.validTo < o.validFrom)
      errors.push("Price 'valid to' date is before 'valid from'.");
  }
  return { ok: errors.length === 0, errors: Array.from(new Set(errors)) };
}
