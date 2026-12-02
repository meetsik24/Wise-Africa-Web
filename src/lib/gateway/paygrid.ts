import "server-only";
import type { CheckoutResult, PaymentGateway, StatusResult } from "./types";
import {
  PAYGRID_DEFAULT_BASE_URL,
  buildCreatePaymentBody,
  customerMessage,
  fromPaygridAmount,
  isRetryable,
  mapPaygridStatus,
  parseVerifiedEvent,
  paygridHeaders,
  parseEnvelope,
  verifyWebhookSignature,
  type ParsedEnvelope,
} from "./paygrid-core";

/** PayGrid by Briq (API host meet.briq.tz). Spec: docs/research/paygrid.md */

function config() {
  return {
    baseUrl: (process.env.PAYGRID_BASE_URL || PAYGRID_DEFAULT_BASE_URL).replace(/\/+$/, ""),
    apiKey: process.env.PAYGRID_API_KEY || "",
    webhookSecret: process.env.PAYGRID_WEBHOOK_SECRET || "",
  };
}

export function paygridConfigured(): boolean {
  return !!process.env.PAYGRID_API_KEY;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function call(
  method: "GET" | "POST",
  path: string,
  opts: { body?: unknown; idempotencyKey?: string; timeoutMs?: number } = {},
): Promise<ParsedEnvelope & { raw: unknown }> {
  const { baseUrl, apiKey } = config();
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: paygridHeaders(apiKey, { idempotencyKey: opts.idempotencyKey, json: opts.body !== undefined }),
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
      cache: "no-store",
    });
  } catch (e) {
    console.warn(`[paygrid] ${method} ${path} network error: ${e instanceof Error ? e.message : e}`);
    return { ...parseEnvelope(0, null), raw: null };
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { non_json: text.slice(0, 500) };
  }
  const env = parseEnvelope(res.status, json);
  if (!env.ok) console.warn(`[paygrid] ${method} ${path} → ${res.status} ${env.errorCode ?? ""} ${env.message ?? ""}`);
  return { ...env, raw: json };
}

function toStatus(env: ParsedEnvelope & { raw: unknown }): StatusResult {
  if (!env.ok || !env.data?.id) {
    return {
      ok: false,
      error: env.message || env.errorCode || `HTTP ${env.httpStatus}`,
      notFound: env.httpStatus === 404,
      rateLimited: env.httpStatus === 429,
      raw: env.raw,
    };
  }
  const d = env.data;
  const currency = d.currency ? String(d.currency).toUpperCase() : null;
  return {
    ok: true,
    providerPaymentId: d.id!,
    state: mapPaygridStatus(d.status),
    amount: currency ? fromPaygridAmount(d.amount, currency) : null,
    currency,
    reference: d.reference ?? null,
    providerReference: d.provider_reference || d.external_id || null,
    channel: [d.type, d.network].filter(Boolean).join(":") || null,
    raw: env.raw,
  };
}

async function getPayment(id: string, refresh = false): Promise<StatusResult> {
  if (!UUID.test(id)) return { ok: false, error: "Invalid PayGrid payment id.", notFound: true };
  const path = `/api/v1/payments/${encodeURIComponent(id)}`;
  if (refresh) {
    const r = await call("POST", `${path}/refresh`);
    if (r.ok && r.data?.id) return toStatus(r);
    // refresh can fail with 502 PROVIDER_ERROR — fall back to a plain read
  }
  return toStatus(await call("GET", path));
}

export const paygridGateway: PaymentGateway = {
  name: "paygrid",
  label: "PayGrid",
  testMode: false,

  async createCheckout(input): Promise<CheckoutResult> {
    const body = buildCreatePaymentBody(input);
    let env = await call("POST", "/api/v1/payments", { body, idempotencyKey: input.idempotencyKey });
    // Timeouts / 429 / 5xx: retry once with the SAME idempotency key (safe per spec).
    if (!env.ok && isRetryable(env.httpStatus)) {
      await new Promise((r) => setTimeout(r, 1500));
      env = await call("POST", "/api/v1/payments", { body, idempotencyKey: input.idempotencyKey });
    }
    // Our reference is already live at PayGrid: adopt the existing payment.
    if (!env.ok && env.errorCode === "DUPLICATE_REFERENCE") {
      const d = (env.details ?? {}) as Record<string, unknown>;
      const existing = typeof d.existing_transaction_id === "string" ? d.existing_transaction_id : null;
      if (existing) {
        const st = await getPayment(existing);
        if (st.ok) {
          const url = ((st.raw as { data?: { payment_url?: string } })?.data?.payment_url || "").trim();
          return { ok: true, providerPaymentId: st.providerPaymentId, checkoutUrl: url || null, state: st.state, raw: st.raw };
        }
      }
    }
    if (!env.ok || !env.data?.id) {
      return { ok: false, error: customerMessage(env), code: env.errorCode ?? `HTTP_${env.httpStatus}`, retryable: isRetryable(env.httpStatus), raw: env.raw };
    }
    const url = (env.data.payment_url || "").trim();
    if (input.method === "card" && !/^https:\/\//i.test(url)) {
      return { ok: false, error: "The card payment page could not be opened. Please try again.", code: "NO_PAYMENT_URL", retryable: false, raw: env.raw };
    }
    return { ok: true, providerPaymentId: env.data.id, checkoutUrl: input.method === "card" ? url : null, state: mapPaygridStatus(env.data.status), raw: env.raw };
  },

  getStatus(id, opts) {
    return getPayment(id, opts?.refresh);
  },

  async parseWebhook({ rawBody, headers }) {
    const check = verifyWebhookSignature(
      rawBody,
      headers.get("x-meetpay-timestamp"),
      headers.get("x-meetpay-signature"),
      config().webhookSecret,
    );
    if (!check.ok) return { valid: false, reason: check.reason };
    return parseVerifiedEvent(rawBody);
  },
};
