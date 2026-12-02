// Pure helpers (no DB, no server-only) so they can be unit tested.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { BookingStatus } from "@/db/schema";

/** Constant-time string comparison (hashes first so different lengths don't leak timing). */
export function constantTimeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

const ORDER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

/** Unique gateway order id: `WA<bookingId>-<8 random chars>` — `[A-Za-z0-9-]`, ≤ 30 chars. */
export function newOrderId(bookingId: number): string {
  const bytes = randomBytes(8);
  let rnd = "";
  for (const b of bytes) rnd += ORDER_ALPHABET[b % ORDER_ALPHABET.length];
  return `WA${bookingId}-${rnd}`;
}

/** 32 random bytes, base64url (43 chars). Used in /pay/[token] links. */
export function newPublicToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isValidPublicToken(s: unknown): s is string {
  return typeof s === "string" && /^[A-Za-z0-9_-]{43}$/.test(s);
}

export function isValidOrderId(s: unknown): s is string {
  return typeof s === "string" && /^[A-Za-z0-9-]{1,40}$/.test(s);
}

/**
 * Normalise a phone number to international MSISDN digits without "+" (e.g. 255712345678).
 * Tanzanian local formats (07…, 06…, 7XXXXXXXX) get the 255 prefix. Returns null if unusable.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountryCode = "255"): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  let digits = trimmed.replace(/[^0-9]/g, "");
  if (!digits) return null;
  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 10) {
    digits = defaultCountryCode + digits.slice(1);
  } else if (digits.length === 9 && /^[67]/.test(digits)) {
    digits = defaultCountryCode + digits;
  }
  if (digits.startsWith("0") || digits.length < 8 || digits.length > 15) return null;
  return digits;
}

// ---------- Money (compare in integer cents to avoid float issues) ----------
export function toCents(v: string | number | null | undefined): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100);
}
export function centsToString(c: number): string {
  return (c / 100).toFixed(2);
}
export function sameAmount(a: string | number | null | undefined, b: string | number | null | undefined): boolean {
  const ca = toCents(a);
  const cb = toCents(b);
  return Number.isFinite(ca) && Number.isFinite(cb) && ca === cb;
}

/**
 * Suggested amount for a new payment link (whole currency units — see report: decimals unconfirmed
 * at the gateway). Deposit % of the confirmed total when nothing is paid yet, otherwise the balance.
 * Never more than what is still payable (balance minus other open links).
 */
export function suggestedLinkAmount(opts: {
  confirmedTotal: number;
  amountPaid: number;
  depositPercent: number;
  openLinksTotal?: number;
}): number {
  const payable = opts.confirmedTotal - opts.amountPaid - (opts.openLinksTotal ?? 0);
  if (payable < 1) return 0;
  const maxWhole = Math.floor(payable + 1e-9);
  if (opts.amountPaid <= 0 && (opts.openLinksTotal ?? 0) <= 0 && opts.depositPercent > 0 && opts.depositPercent < 100) {
    const deposit = Math.ceil((opts.confirmedTotal * opts.depositPercent) / 100 - 1e-9);
    return Math.max(1, Math.min(deposit, maxWhole));
  }
  return maxWhole;
}

/** Booking status after a refund changed amount_paid (statusAfterPayment only moves forward). */
export function statusAfterRefund(
  current: BookingStatus,
  confirmedTotal: number,
  amountPaidAfter: number,
): BookingStatus {
  if (amountPaidAfter <= 0.005) return "refunded";
  if (current === "payment_received" && amountPaidAfter + 0.005 < confirmedTotal) return "partially_paid";
  return current;
}

/** Statuses from which a payment link may be created (balance must be > 0). */
export const LINKABLE_STATUSES: BookingStatus[] = ["awaiting_payment", "partially_paid", "confirmed"];
/** Statuses that are moved to awaiting_payment when a link is created (confirmed_total required). */
export const PRE_PAYMENT_STATUSES: BookingStatus[] = ["pending_review", "awaiting_customer_confirmation"];
