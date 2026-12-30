import "server-only";
import type { CheckoutResult, PaymentGateway } from "./types";
import {
  PESAPAL_BASE_URL,
  TRACKING_ID,
  asObject,
  buildOrder,
  customerError,
  isPesapalUrl,
  parseStatus,
  pesapalEnv,
  pesapalError,
} from "./pesapal-core";

/** Pesapal API 3.0. One hosted page takes cards and mobile money. */

function config() {
  const env = pesapalEnv(process.env.PESAPAL_ENV);
  return {
    env,
    baseUrl: PESAPAL_BASE_URL[env],
    key: process.env.PESAPAL_CONSUMER_KEY?.trim() || "",
    secret: process.env.PESAPAL_CONSUMER_SECRET?.trim() || "",
    ipnId: process.env.PESAPAL_IPN_ID?.trim() || "",
  };
}

export function pesapalConfigured(): boolean {
  const c = config();
  return !!c.key && !!c.secret;
}

export function pesapalSandbox(): boolean {
  return config().env === "sandbox";
}

interface Reply {
  http: number;
  body: unknown;
}

async function request(method: "GET" | "POST", path: string, body?: unknown, token?: string): Promise<Reply> {
  try {
    const res = await fetch(`${config().baseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    const text = await res.text();
    try {
      return { http: res.status, body: text ? JSON.parse(text) : null };
    } catch {
      return { http: res.status >= 200 && res.status < 300 ? 502 : res.status, body: { message: "Unreadable answer from Pesapal." } };
    }
  } catch (e) {
    console.warn(`[pesapal] ${method} ${path.split("?")[0]} network error: ${e instanceof Error ? e.message : e}`);
    return { http: 0, body: null };
  }
}

// Tokens live at most 5 minutes; reuse one until a minute before it ends.
let cachedToken: { value: string; until: number; for: string } | null = null;

async function getToken(fresh = false): Promise<string> {
  const { key, secret, baseUrl } = config();
  const owner = `${baseUrl}|${key}`;
  if (!fresh && cachedToken?.for === owner && cachedToken.until > Date.now()) return cachedToken.value;
  const r = await request("POST", "/api/Auth/RequestToken", { consumer_key: key, consumer_secret: secret });
  const err = pesapalError(r.http, r.body);
  const token = asObject(r.body).token;
  if (err || typeof token !== "string" || !token) throw new Error(`Pesapal sign-in failed: ${err?.code ?? "no token"}`);
  const expiry = Date.parse(String(asObject(r.body).expiryDate ?? ""));
  const until = Math.min(Number.isFinite(expiry) ? expiry : Infinity, Date.now() + 5 * 60_000) - 60_000;
  cachedToken = { value: token, until, for: owner };
  return token;
}

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<Reply> {
  const r = await request(method, path, body, await getToken());
  // An expired token comes back as HTTP 401 or as this error code: sign in again once.
  if (r.http === 401 || pesapalError(r.http, r.body)?.code === "invalid_api_credentials_provided") {
    return request(method, path, body, await getToken(true));
  }
  return r;
}

let cachedIpn: { id: string; for: string } | null = null;

/** Pesapal needs our notification URL registered once; find it, or register it on first use. */
async function notificationId(url: string): Promise<string> {
  const { ipnId, baseUrl, key } = config();
  if (ipnId) return ipnId;
  const owner = `${baseUrl}|${key}|${url}`;
  if (cachedIpn?.for === owner) return cachedIpn.id;
  const list = await call("GET", "/api/URLSetup/GetIpnList");
  const known = Array.isArray(list.body)
    ? list.body.map(asObject).find((x) => x.url === url && typeof x.ipn_id === "string" && (x.ipn_status === undefined || Number(x.ipn_status) === 1))
    : undefined;
  let id = known?.ipn_id as string | undefined;
  if (!id) {
    const r = await call("POST", "/api/URLSetup/RegisterIPN", { url, ipn_notification_type: "POST" });
    const err = pesapalError(r.http, r.body);
    id = asObject(r.body).ipn_id as string | undefined;
    if (err || !id) throw new Error(`Pesapal IPN registration failed: ${err?.code ?? "no ipn_id"}`);
  }
  cachedIpn = { id, for: owner };
  return id;
}

export const pesapalGateway: PaymentGateway = {
  name: "pesapal",
  get label() {
    return pesapalSandbox() ? "Pesapal (sandbox)" : "Pesapal";
  },
  get testMode() {
    return pesapalSandbox();
  },
  hostedMethods: true,

  async createCheckout(input): Promise<CheckoutResult> {
    let r: Reply;
    try {
      const order = buildOrder(input, await notificationId(input.webhookUrl));
      r = await call("POST", "/api/Transactions/SubmitOrderRequest", order);
      // Sending the same order id again returns the existing order, so one retry is safe.
      if (r.http === 0 || r.http >= 502) r = await call("POST", "/api/Transactions/SubmitOrderRequest", order);
    } catch (e) {
      const code = e instanceof Error ? e.message : "error";
      console.error(`[pesapal] ${code}`);
      return { ok: false, error: customerError(""), code: code.slice(0, 200), retryable: true };
    }
    const err = pesapalError(r.http, r.body);
    if (err) {
      console.warn(`[pesapal] order ${input.reference} refused: ${err.code} ${err.message}`);
      return { ok: false, error: customerError(err.code), code: err.code, retryable: r.http === 0 || r.http >= 500, raw: r.body };
    }
    const b = asObject(r.body);
    const id = typeof b.order_tracking_id === "string" ? b.order_tracking_id : "";
    const url = typeof b.redirect_url === "string" ? b.redirect_url.trim() : null;
    if (!TRACKING_ID.test(id) || !isPesapalUrl(url)) {
      return { ok: false, error: "The payment page could not be opened. Please try again.", code: "NO_PAYMENT_URL", retryable: false, raw: r.body };
    }
    return { ok: true, providerPaymentId: id, checkoutUrl: url, state: "pending", raw: r.body };
  },

  async getStatus(id) {
    if (!TRACKING_ID.test(id)) return { ok: false, error: "Invalid Pesapal tracking id.", notFound: true };
    const r = await call("GET", `/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(id)}`);
    return parseStatus(id, r.http, r.body);
  },

  async cancel(id) {
    if (!TRACKING_ID.test(id)) return false;
    const r = await call("POST", "/api/Transactions/CancelOrder", { order_tracking_id: id });
    return !pesapalError(r.http, r.body);
  },

  /** Pesapal does not sign its notifications; they use their own route and are only a hint to re-check. */
  async parseWebhook() {
    return { valid: false, reason: "wrong_route" };
  },
};
