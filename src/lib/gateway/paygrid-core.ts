// Pure PayGrid helpers (no network, no DB) — unit tested in paygrid-core.test.ts.
// Spec: docs/research/paygrid.md
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CheckoutInput, GatewayPaymentState } from "./types";

export const PAYGRID_DEFAULT_BASE_URL = "https://meet.briq.tz";
export const PAYGRID_SIGNATURE_TOLERANCE_SEC = 300;

// ---------- Amounts ----------
/**
 * How PayGrid expects `amount`. The spec documents only integer TZS examples; for USD it is
 * UNCERTAIN whether `amount` is major units (125.50) or cents (12550). Best reading of the spec:
 * major units. Override with PAYGRID_AMOUNT_UNIT=minor once Briq confirms otherwise.
 * TODO(go-live): confirm USD amount format with Briq (question 4 in docs/research/paygrid.md §11).
 */
export type AmountUnit = "major" | "minor";

export function amountUnit(env: string | undefined = process.env.PAYGRID_AMOUNT_UNIT): AmountUnit {
  return env === "minor" ? "minor" : "major";
}

/** Our major-unit amount → PayGrid `amount`. */
export function toPaygridAmount(amount: number, currency: string, unit: AmountUnit = amountUnit()): number {
  const cents = Math.round(amount * 100);
  if (currency.toUpperCase() === "TZS") return Math.round(amount); // TZS has no minor unit in practice
  return unit === "minor" ? cents : cents / 100;
}

/** PayGrid `amount` → our major units (inverse of toPaygridAmount). */
export function fromPaygridAmount(value: unknown, currency: string, unit: AmountUnit = amountUnit()): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  if (currency.toUpperCase() === "TZS") return n;
  return unit === "minor" ? n / 100 : n;
}

// ---------- Status ----------
export function mapPaygridStatus(s: unknown): GatewayPaymentState {
  switch (String(s ?? "").toLowerCase()) {
    case "pending":
    case "processing":
      return "pending";
    case "completed":
      return "completed";
    // partially_refunded / refunded: was completed then refunded in the dashboard — needs a human
    // (staff record refunds manually), so treat as unknown and change nothing automatically.
    case "failed":
      return "failed";
    case "cancelled":
    case "canceled":
      return "cancelled";
    case "expired":
      return "expired";
    default:
      return "unknown";
  }
}

// ---------- Request building ----------
export function splitName(full: string): { firstname: string; lastname: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstname: "Guest", lastname: "Guest" };
  if (parts.length === 1) return { firstname: parts[0], lastname: parts[0] };
  return { firstname: parts.slice(0, -1).join(" "), lastname: parts[parts.length - 1] };
}

/** Body for POST /api/v1/payments (card = hosted checkout, mobile = USSD push). */
export function buildCreatePaymentBody(input: CheckoutInput, unit: AmountUnit = amountUnit()): Record<string, unknown> {
  const c = input.customer;
  const base: Record<string, unknown> = {
    amount: toPaygridAmount(input.amount, input.currency, unit),
    currency: input.currency.toUpperCase(),
    type: input.method,
    phone: c.phone,
    reference: input.reference,
    webhook_url: input.webhookUrl,
  };
  if (input.metadata && Object.keys(input.metadata).length) base.metadata = input.metadata;
  if (input.method === "card") {
    base.customer = {
      firstname: c.firstname,
      lastname: c.lastname,
      email: c.email,
      address: c.address ?? "",
      city: c.city ?? "",
      state: c.state ?? "",
      postcode: c.postcode ?? "",
      country: (c.country ?? "").toUpperCase(),
    };
    base.redirect_url = input.returnUrl;
    base.cancel_url = input.cancelUrl;
  } else {
    base.customer = { firstname: c.firstname, lastname: c.lastname, email: c.email };
  }
  return base;
}

export function paygridHeaders(apiKey: string, opts: { idempotencyKey?: string; json?: boolean } = {}): Record<string, string> {
  const h: Record<string, string> = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };
  if (opts.json) h["Content-Type"] = "application/json";
  if (opts.idempotencyKey) h["Idempotency-Key"] = opts.idempotencyKey;
  return h;
}

// ---------- Webhook signatures ----------
/** `sha256=` + hex(HMAC-SHA256(key, "{timestamp}.{rawBody}")) */
export function signWebhook(rawBody: string, timestamp: string, key: string): string {
  return "sha256=" + createHmac("sha256", key).update(`${timestamp}.${rawBody}`, "utf8").digest("hex");
}

export type SignatureCheck = { ok: true } | { ok: false; reason: "missing_headers" | "stale_timestamp" | "bad_signature" | "no_secret" };

/** Verify X-MeetPay-Signature over the RAW body with a ±5 min window (constant-time compare). */
export function verifyWebhookSignature(
  rawBody: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
  key: string | undefined,
  nowMs: number = Date.now(),
): SignatureCheck {
  if (!key) return { ok: false, reason: "no_secret" };
  if (!timestampHeader || !signatureHeader || !signatureHeader.startsWith("sha256=")) return { ok: false, reason: "missing_headers" };
  if (!/^\d{9,11}$/.test(timestampHeader.trim())) return { ok: false, reason: "stale_timestamp" };
  const ts = Number(timestampHeader);
  if (Math.abs(nowMs / 1000 - ts) > PAYGRID_SIGNATURE_TOLERANCE_SEC) return { ok: false, reason: "stale_timestamp" };
  const expected = createHmac("sha256", key).update(`${timestampHeader}.${rawBody}`, "utf8").digest();
  const hex = signatureHeader.slice(7).trim();
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) return { ok: false, reason: "bad_signature" };
  const received = Buffer.from(hex, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected) ? { ok: true } : { ok: false, reason: "bad_signature" };
}

// ---------- Response envelope ----------
export interface PaygridPaymentData {
  id?: string;
  reference?: string;
  provider_reference?: string;
  external_id?: string;
  amount?: number | string;
  currency?: string;
  type?: string;
  status?: string;
  network?: string;
  payment_url?: string;
  phone?: string;
}

export interface ParsedEnvelope {
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  message: string | null;
  data: PaygridPaymentData | null;
  details: unknown;
}

export function parseEnvelope(httpStatus: number, body: unknown): ParsedEnvelope {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const ok = httpStatus >= 200 && httpStatus < 300 && b.status !== "error";
  const data = b.data && typeof b.data === "object" && !Array.isArray(b.data) ? (b.data as PaygridPaymentData) : null;
  return {
    ok,
    httpStatus,
    errorCode: typeof b.error_code === "string" ? b.error_code : null,
    message: typeof b.message === "string" ? b.message : null,
    data,
    details: b.details ?? null,
  };
}

/** Errors worth retrying with the SAME idempotency key (timeouts, 429, 5xx). */
export function isRetryable(httpStatus: number): boolean {
  return httpStatus === 0 || httpStatus === 429 || httpStatus >= 500;
}

/** Customer-safe message for a failed create. */
export function customerMessage(env: ParsedEnvelope): string {
  switch (env.errorCode) {
    case "PAYMENT_DECLINED":
    case "INSUFFICIENT_FUNDS":
      return "The payment was declined. Please try again or use another card/number.";
    case "VALIDATION_ERROR":
    case "PAYMENT_FAILED":
    case "INVALID_PAYMENT_DETAILS":
      return "Some payment details were not accepted. Please check your details (phone, address, country) and try again.";
    case "TRANSACTION_LIMIT_EXCEEDED":
      return "This amount exceeds the payment limit for this method. Please contact us.";
    case "RATE_LIMIT_EXCEEDED":
      return "The payment service is busy. Please try again in a minute.";
    default:
      return isRetryable(env.httpStatus)
        ? "The payment service is temporarily unavailable. Please try again in a few minutes."
        : "The payment could not be started. Please contact us.";
  }
}

// ---------- Webhook payload ----------
/** Parse a webhook body whose signature has already been verified. Shared with the simulator. */
export function parseVerifiedEvent(rawBody: string) {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(rawBody);
    if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("not an object");
  } catch {
    return { valid: false as const, reason: "invalid_json" };
  }
  const data = (j.data && typeof j.data === "object" ? j.data : {}) as Record<string, unknown>;
  const event = typeof j.event === "string" ? j.event : typeof j.type === "string" ? j.type : "unknown";
  return {
    valid: true as const,
    eventId: typeof j.event_id === "string" && j.event_id ? j.event_id : null,
    event,
    isTest: event === "webhook.test" || data.status === "test",
    providerPaymentId: typeof j.transaction_id === "string" && j.transaction_id ? j.transaction_id : null,
    reference: typeof j.merchant_reference === "string" && j.merchant_reference ? j.merchant_reference : null,
    reportedStatus: typeof data.status === "string" ? data.status : typeof j.status === "string" ? (j.status as string) : null,
    payload: j,
  };
}
