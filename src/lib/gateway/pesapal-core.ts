// Pure Pesapal API 3.0 helpers (no DB, no network) so they can be unit tested.
// Docs: https://developer.pesapal.com/overview/
import type { CheckoutInput, GatewayPaymentState, StatusResult } from "./types";

export const PESAPAL_BASE_URL = {
  sandbox: "https://cybqa.pesapal.com/pesapalv3",
  live: "https://pay.pesapal.com/v3",
} as const;
export type PesapalEnv = keyof typeof PESAPAL_BASE_URL;

/** Only the exact word "live" uses real money. */
export function pesapalEnv(value: string | undefined): PesapalEnv {
  return value?.trim().toLowerCase() === "live" ? "live" : "sandbox";
}

export const TRACKING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Json = Record<string, unknown>;
export const asObject = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Pesapal answers most failures with HTTP 200 and `status: "500"` in the body. */
export function pesapalError(httpStatus: number, body: unknown): { code: string; message: string } | null {
  const b = asObject(body);
  const e = asObject(b.error);
  const failed = httpStatus < 200 || httpStatus >= 300 || (b.status !== undefined && String(b.status) !== "200") || !!str(e.code);
  if (!failed) return null;
  return {
    code: str(e.code) ?? `HTTP_${httpStatus}`,
    message: str(e.message) ?? str(b.message) ?? `Pesapal answered with HTTP ${httpStatus}.`,
  };
}

export function buildOrder(input: CheckoutInput, notificationId: string) {
  const c = input.customer;
  const bookingRef = input.metadata?.booking_ref;
  return {
    id: input.reference,
    currency: input.currency,
    amount: input.amount,
    description: `WiseAfrica booking ${bookingRef || input.reference}`.slice(0, 100),
    callback_url: input.returnUrl,
    cancellation_url: input.cancelUrl,
    notification_id: notificationId,
    billing_address: {
      email_address: c.email,
      phone_number: c.phone,
      first_name: c.firstname,
      last_name: c.lastname,
      ...(c.country ? { country_code: c.country } : {}),
    },
  };
}

/** The customer is only ever sent to Pesapal's own payment page. */
export function isPesapalUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "pesapal.com" || u.hostname.endsWith(".pesapal.com"));
  } catch {
    return false;
  }
}

const STATES: Record<string, GatewayPaymentState> = { "0": "pending", "1": "completed", "2": "failed", "3": "failed" };

/** Read a GetTransactionStatus answer. An order nobody paid yet comes back as an "error" and means pending. */
export function parseStatus(trackingId: string, httpStatus: number, body: unknown): StatusResult {
  const b = asObject(body);
  const err = pesapalError(httpStatus, body);
  const unpaid = err?.code === "payment_details_not_found";
  if (err && !unpaid) {
    return { ok: false, error: err.message, notFound: err.code === "invalid_order_tracking_id", rateLimited: httpStatus === 429, raw: body };
  }
  const reported = str(b.order_tracking_id);
  if (reported && reported.toLowerCase() !== trackingId.toLowerCase()) return { ok: false, error: "Pesapal answered for a different order.", raw: body };
  const code = b.status_code === undefined || b.status_code === null ? "" : String(b.status_code);
  const amount = typeof b.amount === "number" ? b.amount : str(b.amount) ? Number(b.amount) : null;
  return {
    ok: true,
    providerPaymentId: trackingId,
    state: unpaid ? "pending" : (STATES[code] ?? "unknown"),
    reversed: !unpaid && code === "3",
    amount: amount !== null && Number.isFinite(amount) ? amount : null,
    currency: str(b.currency)?.toUpperCase() ?? null,
    reference: str(b.merchant_reference),
    providerReference: str(b.confirmation_code),
    channel: str(b.payment_method)?.slice(0, 60) ?? null,
    raw: body,
  };
}

export interface IpnMessage {
  trackingId: string | null;
  reference: string | null;
  type: string;
}

/** IPN fields arrive in the query string (GET) or as JSON (POST); letter case differs between the two. */
export function parseIpn(fields: Json): IpnMessage {
  const lower = new Map(Object.entries(fields).map(([k, v]) => [k.toLowerCase(), v]));
  const id = str(lower.get("ordertrackingid"));
  return {
    trackingId: id && TRACKING_ID.test(id) ? id : null,
    reference: str(lower.get("ordermerchantreference"))?.slice(0, 80) ?? null,
    type: str(lower.get("ordernotificationtype"))?.slice(0, 40) ?? "IPNCHANGE",
  };
}

/** Text that is safe to show to the customer. */
export function customerError(code: string): string {
  if (code === "invalid_payment_currency") return "Online payment is not available in this currency. Please contact us.";
  if (code === "amount_exceeds_default_limit" || code === "maximum_amount_limit_exceeded") return "This amount is above the online payment limit. Please contact us.";
  if (code.includes("email") || code.includes("phone") || code.includes("billing")) return "Some details were not accepted. Please check your email and phone number.";
  return "The payment service is temporarily unavailable. Please try again in a few minutes.";
}
