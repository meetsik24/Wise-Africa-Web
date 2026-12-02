# PayGrid by Briq: integration research

Research date: 2026-12-03. Research only, no app code.

## 0. Sources and access

The official developer docs are **public, with no login**. They are a Mintlify site at **https://paydocs.briq.tz**. The marketing site https://paygrid.briq.tz links to them ("Read the docs"). I read every page listed in the docs index (https://paydocs.briq.tz/llms.txt) as raw Markdown, plus the OpenAPI 3.1 spec (https://paydocs.briq.tz/api-reference/openapi.json).

| Source | URL | Notes |
|---|---|---|
| Marketing home | https://paygrid.briq.tz | Products, fees, links |
| Pricing | https://paygrid.briq.tz/pricing | Fees, settlement times |
| Terms | https://paygrid.briq.tz/terms | Refunds, chargebacks, settlement (last updated 2026-06-10) |
| Docs index | https://paydocs.briq.tz/llms.txt | Lists every page (28 pages plus the OpenAPI spec) |
| Quickstart | https://paydocs.briq.tz/quickstart | |
| API intro | https://paydocs.briq.tz/api-reference/introduction | |
| OpenAPI spec | https://paydocs.briq.tz/api-reference/openapi.json | Source for the schemas below |
| Idempotency | https://paydocs.briq.tz/guides/idempotency | |
| Errors | https://paydocs.briq.tz/guides/errors | |
| Card / mobile / QR guides | https://paydocs.briq.tz/guides/payments/create-card, `/create-mobile`, `/create-dynamic-qr` | |
| Card API reference | https://paydocs.briq.tz/api-reference/payments/create-card | |
| Track payments | https://paydocs.briq.tz/guides/payments/status | |
| Webhooks | https://paydocs.briq.tz/guides/webhooks/overview, `/setup`, `/verify-signatures`, `/handle-events`, `/payloads` | |
| Account, payouts | https://paydocs.briq.tz/guides/account, https://paydocs.briq.tz/guides/payouts | |

**Not found or not available:**
- No official SDK on npm. A search for "paygrid" on npm returns only unrelated crypto packages: `@paygrid-network/sdk`, `@qhristen/paygrid` and `join-paygrid`. The marketing site says "drop in our SDK" (https://paygrid.briq.tz), but the docs name no SDK.
- I found no official GitHub repository. GitHub code search found unofficial integrations by Briq-affiliated developers (orgs `BRIQ-BLOCK` and `meetsik24`, for example `meetsik24/reep-api/internal/paygrid/paygrid.go`). They confirm the base URL and the webhook headers, but they are **not documentation**.
- The docs publish no sandbox base URL, test card numbers or test phone numbers.
- The docs say "docs.briq.tz" and "developers.briq.tz" are not where the docs live, and I did not check those hosts. The real docs host is paydocs.briq.tz.
- The marketing page shows `curl -X POST https://api.paygrid.com/v1/payments -H "Authorization: Bearer sec_key_..."` (https://paygrid.briq.tz). This **contradicts the docs** (see §2) and looks like illustrative marketing copy. Ignore it.

Naming: the platform's internal name is "MeetPay". It shows up in the API host (`meet.briq.tz`), the webhook headers (`X-MeetPay-*`) and the webhook User-Agent (`MeetPay-Webhook/1.0`) (https://paydocs.briq.tz/guides/webhooks/verify-signatures).

---

## 1. Product overview

- **Payment methods (collections):**
  - Mobile money: M-Pesa (vodacom), Mixx by Yas / Tigo Pesa (tigo), Airtel Money, Halopesa (halotel) and T-Pesa (ttcl).
  - Cards.
  - Dynamic QR.
  - Sources: https://paygrid.briq.tz, https://paydocs.briq.tz/quickstart.
- **Card brands:** the docs never name Visa or Mastercard. They only say "card" and "hosted card checkout". UNCERTAIN which brands are accepted, and whether foreign-issued cards work.
- **Bank transfer as a collection method:** not offered. "Bank" exists only as a **payout** channel (https://paydocs.briq.tz/guides/payouts).
- **Currencies on create payment:** `TZS`, `USD`, `KES`, `UGX`, with `TZS` as the default (OpenAPI `CreatePaymentRequest.currency`; https://paydocs.briq.tz/guides/payments/create-card).
  - Payouts are `TZS` only (OpenAPI `CreatePayoutRequest.currency`).
  - The balance example is in TZS (https://paydocs.briq.tz/guides/account).
  - UNCERTAIN how a USD card payment settles: FX rate, who bears the FX cost, and whether the merchant balance is multi-currency.
- **Integration styles:**
  1. **Direct API, mobile money** (`type: "mobile"`): PayGrid sends a USSD push to the customer's phone and the customer enters their PIN. There is no hosted page (https://paydocs.briq.tz/guides/payments/create-mobile).
  2. **Hosted card checkout** (`type: "card"`): the response includes a `payment_url`. You redirect the customer there, PayGrid handles the card details (PCI scope stays with PayGrid), and the customer is redirected back to `redirect_url` or `cancel_url`. "The link is also sent to the customer's email and phone" (https://paydocs.briq.tz/guides/payments/create-card).
  3. **Dynamic QR** (`type: "dynamic-qr"`): the response includes a `qr_code` and a fallback `payment_url` (https://paydocs.briq.tz/guides/payments/create-dynamic-qr).
- **Payment links and shop pages:** these exist as a **no-code dashboard product** ("Create a link in seconds… No code needed", plus WhatsApp sharing and shop pages like `paygrid.briq.tz/shop/<slug>`) (https://paygrid.briq.tz).
  - There is **no API endpoint** for creating payment links (https://paydocs.briq.tz/api-reference/introduction lists every endpoint).
  - Via the API, the nearest equivalent is the `payment_url` of a card or QR payment. It **expires about 30 minutes after creation** (https://paydocs.briq.tz/api-reference/payments/create-card).
  - UNCERTAIN whether dashboard payment links have a longer lifetime, whether they support USD, and whether they fire the same webhooks.
- **Fees:**
  - 2% per collection, for mobile money, cards and QR alike.
  - TZS 2,000 per payout.
  - TZS 0 monthly fee.
  - Settlement: mobile money is instant; cards arrive "instantly to next business day"; bank payouts take "minutes to 2 business days".
  - Source: https://paygrid.briq.tz/pricing.
  - The fee is deducted from settlement, not added to the customer's charge (`margin_amount`: "PayGrid fee — deducted from settlement, not added to the customer charge"; `total_amount` "Equals amount") (OpenAPI `Payment`).

## 2. Environments, base URLs, credentials

| Item | Value | Source |
|---|---|---|
| Production base URL | `https://meet.briq.tz` (paths under `/api/v1/`) | OpenAPI `servers`; https://paydocs.briq.tz/quickstart |
| Other server in the spec | `http://localhost:8081` ("Local Development"), which is Briq-internal and not useful to us | OpenAPI `servers` |
| Sandbox base URL | **None published.** Test and live keys use the same host; the environment is chosen by the key prefix | https://paydocs.briq.tz/quickstart; https://paydocs.briq.tz/api-reference/ping (returns `environment`: `production` or `test`) |
| Dashboard | https://paygrid.briq.tz (sign-up at `/sign-up`, sign-in at `/sign-in`) | https://paygrid.briq.tz |
| API keys | Generated in the dashboard: `sk_test_...` or `sk_live_...` | https://paydocs.briq.tz/quickstart |
| `api_secret` | "Shown once at registration". **Not used** for API auth or for webhooks | https://paydocs.briq.tz/guides/webhooks/verify-signatures |
| Webhook signing key | A separate secret, **provisioned by PayGrid support**. Contact `sms@briq.tz` (the mailto link on the docs page) | https://paydocs.briq.tz/guides/webhooks/verify-signatures |
| Support | WhatsApp or phone +255 788 344 348 | https://paygrid.briq.tz |

The docs leave these points about **test mode** open:
- "Creating a payment with a test key returns `403 TEST_MODE_UNAVAILABLE` unless test mode is enabled on the platform — when it is, test payments run in a sandbox and never touch real balances" (https://paydocs.briq.tz/quickstart). So a sandbox may or may not be enabled. UNCERTAIN; ask Briq.
- Read endpoints (ping, get, list, balance) work with test keys.
- Payouts are always blocked for test keys.
- Merchant onboarding may require identity and business verification (KYB) (https://paygrid.briq.tz/terms §3).

## 3. Authentication

- API key only. The header is `Authorization: Bearer <api_key>` (https://paydocs.briq.tz/api-reference/introduction; OpenAPI `securitySchemes.bearerAuth`).
- There is **no token endpoint, no OAuth and no request signing or HMAC on outbound API calls**: "API key auth only" (https://paydocs.briq.tz/quickstart).
- `Content-Type: application/json` is required on POST requests with a body (doc examples).
- `Idempotency-Key: <string ≤255>` is **required** on `POST /api/v1/payments` and recommended on `POST /api/v1/payouts` (https://paydocs.briq.tz/guides/idempotency).
- I confirmed live: an unauthenticated `GET https://meet.briq.tz/api/v1/ping` returns HTTP 401 with `{"code":401,"error_code":"unauthorized","message":"Authorization header is required","status":"error"}`.
- The keys must stay server-side (https://paygrid.briq.tz/terms §7).

```ts
// Header construction (server-only)
function paygridHeaders(opts: { idempotencyKey?: string; json?: boolean } = {}) {
  const h: Record<string, string> = {
    Authorization: `Bearer ${process.env.PAYGRID_API_KEY!}`, // sk_live_... / sk_test_...
    Accept: "application/json",
  };
  if (opts.json) h["Content-Type"] = "application/json";
  if (opts.idempotencyKey) h["Idempotency-Key"] = opts.idempotencyKey; // REQUIRED for POST /payments
  return h;
}
```

## 4. Endpoints

Every endpoint is listed at https://paydocs.briq.tz/api-reference/introduction and in the OpenAPI spec.

| Method & path | Purpose |
|---|---|
| `GET /api/v1/ping` | Validate the key. Returns `merchant_id`, `merchant_name`, `environment` (`production`/`test`), `key_name` and message `pong` (https://paydocs.briq.tz/api-reference/ping) |
| `GET /api/v1/merchants/me` | Profile: `id, name, email, phone, role, webhook_url, callback_url, is_active, created_at` (https://paydocs.briq.tz/api-reference/merchants/profile) |
| `PUT /api/v1/merchants/me` | Update `name, phone, callback_url, webhook_url` (OpenAPI only; undocumented in the guides) |
| `GET /api/v1/merchants/me/balance` | Balance (https://paydocs.briq.tz/guides/account). `/balance/details` is also mentioned |
| `POST /api/v1/payments` | Create a payment (`type`: `mobile`, `card` or `dynamic-qr`) |
| `GET /api/v1/payments` | List payments: `page` (default 1) and `per_page` (default 10, max 100), newest first. **No filter by reference or status is documented** (https://paydocs.briq.tz/guides/payments/status) |
| `GET /api/v1/payments/{id}` | Get the current status. "Safe to poll every 2–5 seconds" (https://paydocs.briq.tz/guides/payments/status) |
| `POST /api/v1/payments/{id}/refresh` | Live upstream status check. Triggers webhooks if the status changed. "Use sparingly"; can return `502 PROVIDER_ERROR` (https://paydocs.briq.tz/api-reference/payments/refresh) |
| `GET /api/v1/payments/{id}/events` | Audit trail, oldest first. Each event has `actor_type`: merchant, system, psp, poller or admin (https://paydocs.briq.tz/api-reference/payments/events) |
| `POST/GET /api/v1/payouts`, `GET /api/v1/payouts/{id}`, `POST .../refresh`, `GET .../events` | Payouts (not needed for WiseAfrica collections) |

The API has **no cancel endpoint and no refund endpoint**.
- The statuses `refunded` and `partially_refunded` exist, but the API cannot create them (OpenAPI `Payment.status`; https://paydocs.briq.tz/guides/payments/status).
- The Terms mention "processing refund instructions you initiate through the Services" (https://paygrid.briq.tz/terms §9).
- UNCERTAIN: refunds are probably handled through the dashboard or support.
- `{id}` must be a UUID, or the API returns `400 INVALID_ID` (https://paydocs.briq.tz/guides/errors).

### 4.1 Response envelope

Source: https://paydocs.briq.tz/api-reference/introduction and https://paydocs.briq.tz/guides/errors.

```json
{ "status": "success", "code": 201, "message": "Payment created successfully", "data": { ... }, "meta": { ... } }
{ "status": "error", "code": 409, "error_code": "DUPLICATE_REFERENCE", "message": "...", "details": { ... } }
```

### 4.2 Create card payment (hosted checkout), the main path for foreign tourists

Sources: https://paydocs.briq.tz/guides/payments/create-card and https://paydocs.briq.tz/api-reference/payments/create-card.

```bash
curl -X POST "https://meet.briq.tz/api/v1/payments" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"amount":5000,"currency":"TZS","type":"card","phone":"255712345678",
       "customer":{"firstname":"John","lastname":"Doe","email":"john@example.com",
                   "address":"123 Samora Ave","city":"Dar es Salaam","state":"Dar es Salaam",
                   "postcode":"11101","country":"TZ"},
       "redirect_url":"https://shop.example.com/payment/success",
       "cancel_url":"https://shop.example.com/payment/cancel",
       "reference":"ORDER_123","webhook_url":"https://api.example.com/paygrid/webhooks"}'
```

**Required fields:**
- `amount`, `currency`, `type: "card"`, `phone`.
- `customer`: firstname, lastname, email, **address, city, state, postcode, country**.
- `redirect_url` and `cancel_url`.
- If the billing address or the URLs are missing, the API returns `400 PAYMENT_FAILED`. Missing basic fields return `400 VALIDATION_ERROR`.
- For card payments, `phone` is not strictly validated to Tanzanian format.

**Response:** `201`, `status: "pending"`, with `payment_url`. It may include `payment_token`; `qr_code` is omitted. An idempotent replay returns `200`.

**Lifetime:** "Unfinished payments expire roughly 30 minutes after creation (PayGrid TTL). The provider-hosted page may allow up to 60 minutes, but PayGrid marks the payment `expired` at ~30 min." (https://paydocs.briq.tz/api-reference/payments/create-card)

"**Trust the webhook over the redirect**" (https://paydocs.briq.tz/guides/payments/create-card).

The docs do not say whether the format of the `country` value is ISO-2 or a free-form name. The example uses `"TZ"`, so ISO-2 is the likely format. UNCERTAIN.

### 4.3 Create mobile payment (USSD push), for locals

Source: https://paydocs.briq.tz/guides/payments/create-mobile.

- **Body:** same as card, minus the address and URLs. `customer` needs only firstname, lastname and a valid email.
- **Minimum amount:** **500 TZS** when the currency is TZS.
- **Phone, TZS:** these all normalize to `255712345678`: `0712345678`, `712345678`, `255712345678`, `+255712345678`. The result must be `255` followed by 6 or 7 and then 8 digits.
- **Phone, other currencies:** must be 10–15 digits in international format.
- **`network`:** optional and auto-detected. Accepted values are `vodacom|tigo|airtel|halotel|ttcl`, plus the aliases `mpesa` and `mixx`.

Example `201` response:

```json
{
  "status": "success", "code": 201, "message": "Payment created successfully",
  "data": {
    "id": "f5d238bd-f8ab-4379-9832-0f1ce6d65cbe",
    "reference": "ORDER_123",
    "provider_reference": "REF-20260609-001",
    "external_id": "EXT-20260609-001",
    "amount": 5000, "margin_amount": 150, "total_amount": 5000,
    "currency": "TZS", "type": "mobile", "status": "pending",
    "phone": "255712345678", "network": "vodacom",
    "created_at": "2026-06-09T12:53:50Z"
  }
}
```

### 4.4 Get payment

Source: https://paydocs.briq.tz/guides/payments/status.

```json
{
  "status": "success", "code": 200, "message": "Payment retrieved successfully",
  "data": {
    "id": "f5d238bd-f8ab-4379-9832-0f1ce6d65cbe", "reference": "ORDER_123",
    "external_id": "EXT-20260609-001", "amount": 5000, "margin_amount": 150, "total_amount": 5000,
    "currency": "TZS", "type": "mobile", "status": "pending", "phone": "255712345678",
    "network": "vodacom", "payment_url": "", "qr_code": "",
    "created_at": "2026-06-09T12:53:50Z", "completed_at": null
  }
}
```

The `GET` response does **not** echo `metadata` in the schema (OpenAPI `Payment`). Only webhooks echo `metadata`.

### 4.5 Field rules

| Field | Rule | Source |
|---|---|---|
| `amount` | JSON `number`. Every example is an integer TZS amount. **Decimal handling for USD (dollars like 125.50 or cents) is undocumented**; it is likely major units, but UNCERTAIN. Card and QR need > 0; TZS mobile needs ≥ 500 | OpenAPI; create-mobile guide |
| `currency` | `TZS`, `USD`, `KES` or `UGX` | OpenAPI |
| `reference` | Optional, max length undocumented (UNCERTAIN). Must be unique among **live** payments (`pending`, `processing`, `completed`); otherwise `409 DUPLICATE_REFERENCE` with `details.existing_transaction_id`, `existing_status` and `reference`. It can be reused after a `failed`, `cancelled` or `expired` payment | https://paydocs.briq.tz/guides/errors |
| `Idempotency-Key` | Required, ≤255 characters, scoped per merchant. Replays return `200` with the original payment and `message: "Payment already exists (idempotency)"`. Safe under concurrent requests | https://paydocs.briq.tz/guides/idempotency |
| `customer.email` | Must be a valid email | create-mobile guide |
| `metadata` | Free-form object. Echoed in webhooks; omitted when empty. Size and type limits undocumented (UNCERTAIN) | OpenAPI; payloads guide |
| `webhook_url`, `callback_url` | In production they must be `https://`, publicly reachable and ≤2048 characters. An invalid URL is dead-lettered and **not retried**. A per-payment value overrides the dashboard default | https://paydocs.briq.tz/guides/webhooks/setup |
| `redirect_url`, `cancel_url` | Required for card, optional for QR | OpenAPI |

## 5. Status values

Sources: https://paydocs.briq.tz/guides/payments/status and OpenAPI `Payment.status`.

| Status | Terminal | Meaning |
|---|---|---|
| `pending` | No | Created and waiting for the customer |
| `processing` | No | Rare or legacy intermediate state |
| `completed` | Yes | Paid |
| `failed` | Yes | Declined or rejected (`failure_reason` may be present in the webhook) |
| `cancelled` | Yes | Cancelled before completion |
| `expired` | Yes | Not completed within ~30 minutes ("occasionally slightly later") |
| `partially_refunded` | (after completion) | **No webhook** is emitted |
| `refunded` | (after completion) | **No webhook** is emitted |

"Only advance your internal order status forward — never backward." (https://paydocs.briq.tz/guides/webhooks/handle-events)

## 6. Errors

Source: https://paydocs.briq.tz/guides/errors. Branch on `error_code`, never on `message`.

| HTTP | error_code | Notes |
|---|---|---|
| 401 | `unauthorized`, `invalid_api_key`, `UNAUTHORIZED`, `MERCHANT_NOT_FOUND` | Do not retry |
| 403 | `TEST_MODE_UNAVAILABLE`, `RISK_CHECK_FAILED`, `TRANSACTION_BLOCKED` | |
| 400 | `VALIDATION_ERROR` (details `[{field,message}]`), `IDEMPOTENCY_KEY_REQUIRED`, `INVALID_ID`, `INVALID_REQUEST`, `PAYMENT_FAILED` | `PAYMENT_FAILED` covers amounts below the minimum and missing card fields |
| 402 | `PAYMENT_DECLINED` (details: `transaction_id`, `status:"failed"`, `reference`), `INSUFFICIENT_FUNDS` | Customer not charged |
| 409 | `DUPLICATE_REFERENCE`, `CONFLICT` | |
| 422 | `INVALID_PAYMENT_DETAILS`, `TRANSACTION_LIMIT_EXCEEDED` | |
| 404 | `RESOURCE_NOT_FOUND` | |
| 429 | `RATE_LIMIT_EXCEEDED` | Check `X-RateLimit-Reset` |
| 500 | `INTERNAL_ERROR`, `FEE_CALCULATION_ERROR` | |
| 502 | `PROVIDER_UNAVAILABLE` (retry with backoff and the same key), `PROVIDER_ERROR` (not automatically retryable on create; refresh is safe to retry) | |

**Retry rules:**
- **Retry with the same Idempotency-Key** after timeouts, `429`, `502 PROVIDER_UNAVAILABLE` and other `5xx` errors.
- **Fix the request first** for `400`, `401`, `403`, `404` and `422`.
- **Don't retry as-is** for `402` and `409` (https://paydocs.briq.tz/guides/errors).

## 7. Rate limits, idempotency, IP allow-listing

- **Rate limit:** 60 requests per minute **per API key**. Every response carries `X-RateLimit-*` headers; the docs name only `X-RateLimit-Reset` explicitly. Over the limit, the API returns `429 RATE_LIMIT_EXCEEDED` (https://paydocs.briq.tz/api-reference/introduction).
  - Implication: one browser tab polling every 2 seconds uses 30 requests per minute. **Do not proxy client polling straight to PayGrid.** Poll your own DB, or cache PayGrid reads.
- **Idempotency:** see §4.5 (https://paydocs.briq.tz/guides/idempotency).
- **IP allow-listing:** not documented, either for our outbound calls or for PayGrid's webhook source IPs. UNCERTAIN.

## 8. Webhooks

### 8.1 Delivery model

Sources: https://paydocs.briq.tz/guides/webhooks/overview and https://paydocs.briq.tz/guides/webhooks/setup.

- **`webhook_url`** receives **every** status transition.
- **`callback_url`** (optional) receives one flatter POST, only for terminal statuses.
- **No webhook at creation**, and there is no `payment.pending` event.
- **Events:** `payment.processing`, `payment.completed`, `payment.failed`, `payment.cancelled` and `payment.expired`. `webhook.test` comes from the dashboard and has a `transaction_id` of all zeros and `data.status: "test"`. Payout events are `payout.processing`, `payout.completed` and `payout.failed`.
- **URL resolution:** per-payment value, then the dashboard default (Settings → Webhooks), then no delivery.

### 8.2 Headers and signature

Source: https://paydocs.briq.tz/guides/webhooks/verify-signatures.

| Header | Value |
|---|---|
| `X-MeetPay-Signature` | `sha256=<hex>` |
| `X-MeetPay-Timestamp` | Unix seconds |
| `X-MeetPay-Delivery-ID` | Unique per delivery attempt |
| `Content-Type` | `application/json` |
| `User-Agent` | `MeetPay-Webhook/1.0` |

```
signature_input = "{timestamp}.{raw_request_body}"
signature       = HMAC-SHA256(webhook_signing_key, signature_input)
header_value    = "sha256=" + hex(signature)
```

- Verify against the **raw body bytes**.
- Enforce a ±5-minute timestamp window yourself. PayGrid "does not reject stale timestamps on delivery".
- Compare in constant time.
- The key is the dedicated **webhook signing key**, which is not `api_key` and not `api_secret`.
- `callback_url` deliveries are signed the same way.

The official Node sample, copied from the docs:

```javascript
function verify(signatureHeader, timestamp, rawBody, signingKey) {
  if (Math.abs(Date.now() / 1000 - parseInt(timestamp, 10)) > 300) return false;
  const expected = crypto.createHmac('sha256', signingKey)
    .update(`${timestamp}.${rawBody}`).digest('hex');
  const received = signatureHeader.replace('sha256=', '');
  if (received.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}
```

A TypeScript version for a Next.js App Router route handler (Node runtime). This is pseudocode, not app code:

```ts
// app/api/webhooks/paygrid/route.ts   — export const runtime = "nodejs";
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyPaygridSignature(rawBody: string, tsHeader: string | null,
                                       sigHeader: string | null, key: string, nowMs = Date.now()): boolean {
  if (!tsHeader || !sigHeader?.startsWith("sha256=")) return false;
  const ts = Number(tsHeader);
  if (!Number.isFinite(ts) || Math.abs(nowMs / 1000 - ts) > 300) return false;
  const expected = createHmac("sha256", key).update(`${tsHeader}.${rawBody}`).digest(); // Buffer
  let received: Buffer;
  try { received = Buffer.from(sigHeader.slice(7), "hex"); } catch { return false; }
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// POST(req):
//   const raw = await req.text();                     // raw body BEFORE JSON.parse
//   if (!verifyPaygridSignature(raw, req.headers.get("x-meetpay-timestamp"),
//        req.headers.get("x-meetpay-signature"), env.PAYGRID_WEBHOOK_SIGNING_KEY)) return 401;
//   const evt = JSON.parse(raw) as PaygridWebhookEvent;
//   if (evt.event === "webhook.test") return 200;
//   INSERT INTO paygrid_webhook_events(event_id, delivery_id, payload) ON CONFLICT (event_id) DO NOTHING;
//   if (conflict) return 200;                          // duplicate retry
//   enqueue/process (see §10), return 200 quickly (<30 s)
```

Note: `req.text()` decodes the body as UTF-8. That is fine because PayGrid sends JSON. To be byte-exact, use `Buffer.from(await req.arrayBuffer())` and run the HMAC over the bytes.

### 8.3 Webhook payload

Source: https://paydocs.briq.tz/guides/webhooks/payloads.

```json
{
  "version": "1.0",
  "event": "payment.completed",
  "event_id": "d4f8a1b2-3c4d-5e6f-7a8b-9c0d1e2f3a4b",
  "transaction_id": "f5d238bd-f8ab-4379-9832-0f1ce6d65cbe",
  "merchant_reference": "ORDER_123",
  "data": {
    "amount": 5000, "currency": "TZS", "status": "completed", "previous_status": "pending",
    "payment_type": "mobile", "provider_reference": "EXT-20250101-001",
    "completed_at": "2026-06-09T12:54:05Z"
  },
  "metadata": { "order_id": "ORD-9876" },
  "timestamp": "2026-06-09T12:54:06Z"
}
```

- The optional fields `data.failure_reason` (failed only), `data.completed_at` and `metadata` are **omitted when empty, never sent as null**.
- `merchant_reference` is always present on webhooks, but may be an empty string.

**Callback payload** (only if `callback_url` is set):

```json
{ "version": "1.0", "type": "transaction.callback", "transaction_id": "...", "merchant_reference": "ORDER_123",
  "amount": 5000, "currency": "TZS", "status": "completed", "payment_type": "mobile",
  "provider_reference": "EXT-...", "completed_at": "...", "metadata": {...}, "timestamp": "..." }
```

### 8.4 Expected response, retries, deduplication

Source: https://paydocs.briq.tz/guides/webhooks/handle-events.

- **Response:** return `2xx` within **30 seconds**. Return `401` on a bad signature.
- **Retries:** "up to 5 attempts per delivery", with delays of about 30s, 2m, 10m and 1h.
- **When retries run out:** the delivery is dead-lettered and PayGrid sends you an **email**. Recover by polling.
- **Deduplication:** webhooks by `event_id`, which is stable across retries (`X-MeetPay-Delivery-ID` changes per attempt). Callbacks by `transaction_id`.
- **Validation:** check that `data.amount`, `data.currency` and `merchant_reference` match the order, and do not fulfil if they drift.
- **Testing:** the dashboard sends a signed `webhook.test`. For local development, use ngrok. After creating a test payment, `POST /payments/{id}/refresh` triggers webhooks (https://paydocs.briq.tz/guides/webhooks/setup).

## 9. TypeScript types

These are derived from the OpenAPI spec and the payload docs. Optionality follows the docs, which say empty fields are omitted.

```ts
export type PaygridCurrency = "TZS" | "USD" | "KES" | "UGX";
export type PaygridPaymentType = "mobile" | "card" | "dynamic-qr";
export type PaygridNetwork = "vodacom" | "tigo" | "airtel" | "halotel" | "ttcl"; // aliases accepted on input: "mpesa" | "mixx"
export type PaygridPaymentStatus =
  | "pending" | "processing" | "completed" | "failed" | "cancelled" | "expired"
  | "partially_refunded" | "refunded";
export const PAYGRID_TERMINAL: ReadonlySet<PaygridPaymentStatus> =
  new Set(["completed", "failed", "cancelled", "expired"]);

export interface PaygridCustomer {
  firstname: string; lastname: string; email: string;
  address?: string; city?: string; state?: string; postcode?: string; country?: string; // all required for card
}
export interface PaygridCardCustomer extends Required<PaygridCustomer> {}

interface PaygridCreateBase {
  amount: number;                 // UNCERTAIN: major units; decimals for USD unconfirmed
  currency: PaygridCurrency;
  phone: string;
  reference?: string;             // unique among live payments
  metadata?: Record<string, unknown>;
  webhook_url?: string;           // https, public, <= 2048 chars
  callback_url?: string;
  network?: PaygridNetwork | "mpesa" | "mixx";
}
export interface PaygridCreateMobile extends PaygridCreateBase { type: "mobile"; customer: PaygridCustomer; }
export interface PaygridCreateCard extends PaygridCreateBase {
  type: "card"; customer: PaygridCardCustomer; redirect_url: string; cancel_url: string;
}
export interface PaygridCreateQr extends PaygridCreateBase {
  type: "dynamic-qr"; customer: PaygridCustomer; redirect_url?: string; cancel_url?: string;
}
export type PaygridCreatePaymentRequest = PaygridCreateMobile | PaygridCreateCard | PaygridCreateQr;

export interface PaygridPayment {
  id: string;                     // UUID — store this; it is the key for GET /payments/{id}
  reference: string;              // our reference
  provider_reference?: string;    // on create response
  external_id?: string;
  amount: number;
  margin_amount: number;          // PayGrid fee, deducted from settlement
  total_amount: number;           // equals amount
  currency: PaygridCurrency;
  type: PaygridPaymentType;
  status: PaygridPaymentStatus;
  phone: string;
  network?: PaygridNetwork;
  payment_url?: string;           // card / dynamic-qr (may be "" on GET for mobile)
  qr_code?: string;
  payment_token?: string;
  created_at: string;             // ISO 8601 UTC
  completed_at?: string | null;
}

export interface PaygridSuccess<T> {
  status: "success"; code: number; message: string; data: T;
  meta?: { current_page: number; per_page: number; total: number; total_pages: number };
}
export interface PaygridError {
  status: "error"; code: number; error_code: string; message: string;
  details?: Array<{ field: string; message: string }> | Record<string, unknown>;
}
export type PaygridEnvelope<T> = PaygridSuccess<T> | PaygridError;

export interface PaygridPaymentEvent {
  id: string; transaction_id: string; status: string; message: string;
  actor_type: "merchant" | "system" | "psp" | "poller" | "admin"; created_at: string;
}

export interface PaygridPing { merchant_id: string; merchant_name: string; environment: "production" | "test"; key_name: string; }

export type PaygridWebhookEventName =
  | "payment.processing" | "payment.completed" | "payment.failed" | "payment.cancelled" | "payment.expired"
  | "payout.processing" | "payout.completed" | "payout.failed" | "webhook.test";

export interface PaygridWebhookEvent {
  version: "1.0";
  event: PaygridWebhookEventName;
  event_id: string;               // dedupe key
  transaction_id: string;         // = PaygridPayment.id
  merchant_reference: string;     // may be ""
  data: {
    amount: number; currency: PaygridCurrency; status: PaygridPaymentStatus | "test";
    previous_status: PaygridPaymentStatus; payment_type: PaygridPaymentType;
    provider_reference: string; failure_reason?: string; completed_at?: string;
  };
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface PaygridCallback {
  version: "1.0"; type: "transaction.callback"; transaction_id: string; merchant_reference?: string;
  amount: number; currency: PaygridCurrency; status: PaygridPaymentStatus; payment_type: PaygridPaymentType;
  provider_reference: string; failure_reason?: string; completed_at?: string;
  metadata?: Record<string, unknown>; timestamp: string;
}
```

## 10. Recommended integration flow for WiseAfrica

The scenario: staff create a payment link for a booking, the customer pays on a hosted page, and the server verifies the payment.

### Key constraint: a PayGrid `payment_url` dies after about 30 minutes

This is documented at https://paydocs.briq.tz/api-reference/payments/create-card. So a URL created when staff "create the link" will usually have expired before a tourist opens the email.

**Recommendation:** the "payment link" staff send should be **our own long-lived URL**, such as `https://wiseafrica.../pay/<opaque-token>`. When the customer opens it, the server creates the PayGrid payment **just-in-time** and redirects to `payment_url`.

### Data model (inferred design)

**`payment_links`** (one per booking request from staff):

| Column | Notes |
|---|---|
| `id` | |
| `booking_id` | |
| `token` | Random, at least 128 bits |
| `amount_minor` | |
| `currency` | |
| `status` | `open`, `paid` or `void` |
| `expires_at` | Our own expiry, for example 7 days |
| `created_by` | |

**`payment_attempts`** (one per PayGrid payment):

| Column | Notes |
|---|---|
| `id` | |
| `link_id` | |
| `idempotency_key` | uuid |
| `reference` | |
| `paygrid_id` | uuid, unique |
| `method` | |
| `amount` | |
| `currency` | |
| `status` | |
| `payment_url` | |
| `created_at` | |
| `completed_at` | |
| `raw` | jsonb |

**`paygrid_webhook_events`** (one per received event):

| Column | Notes |
|---|---|
| `event_id` | Primary key |
| `delivery_id` | |
| `transaction_id` | |
| `event` | |
| `payload` | jsonb |
| `received_at` | |
| `processed_at` | |

### Flow

1. **Staff create the link** (admin UI, server action):
   - Insert a `payment_links` row with the amount, currency and our expiry.
   - Email or WhatsApp the customer `/pay/<token>`.
   - No PayGrid call happens yet.
2. **Customer opens `/pay/<token>`.** Our page shows the booking summary and asks for the **card billing address**: address, city, state or region, postcode and country. PayGrid requires these for card payments. Also ask for the phone number, since PayGrid requires it for every payment type. Locals may instead choose mobile money.
3. **Server creates the attempt** (POST handler):
   - **Reuse an existing attempt:** if a `pending` attempt younger than about 25 minutes exists, redirect to its `payment_url`.
   - **Otherwise, create a new attempt:** insert an attempt row first, with a new `idempotency_key` and `reference = <bookingRef>-<attemptNo>`.
     - The reference must be unique among live payments, so a per-attempt suffix avoids `409` errors.
   - **Call PayGrid:** `POST /api/v1/payments` with:
     - `type: "card"`
     - the amount and currency
     - `metadata: { booking_id, link_id, attempt_id }`
     - `webhook_url = https://<site>/api/webhooks/paygrid`
     - `redirect_url = https://<site>/pay/<token>/return?a=<attempt_id>`
     - `cancel_url = .../cancelled?a=<attempt_id>`
   - **On a timeout or `5xx`/`429`,** retry with the **same** Idempotency-Key.
   - **On `409 DUPLICATE_REFERENCE`,** call `GET` on `details.existing_transaction_id` and adopt that payment.
   - **On `402`,** show "card declined, try again".
   - **Then** store `paygrid_id` and `payment_url`, and respond with a 303 redirect to `payment_url`.
   - For mobile money, skip the redirect: show a "check your phone" page that polls **our** API, which in turn reads our DB.
4. **Customer returns to `redirect_url`.**
   - **Never mark the booking paid from the redirect.**
   - The server calls `GET /api/v1/payments/{paygrid_id}` (server to server), using the stored id, never one from query parameters.
   - If the status is `completed` **and** the amount and currency match the attempt, mark the attempt paid. Use the same idempotent "apply" function as the webhook.
   - If the status is still `pending`, show "confirming…" and let the client poll our endpoint. That endpoint may re-`GET` PayGrid at most every 5 seconds per attempt, because of the 60 requests per minute limit. Optionally call `/refresh` once after about 60 seconds.
5. **Webhook** (`/api/webhooks/paygrid`, Node runtime):
   - Verify the HMAC over the raw body and the ±300 s window. Return `401` if either fails.
   - Ack `webhook.test` with `200`.
   - `INSERT ... ON CONFLICT (event_id) DO NOTHING`. On a duplicate, return `200`.
   - Look up the attempt by `transaction_id` (= `paygrid_id`). Fall back to `merchant_reference` or `metadata.attempt_id`. If nothing is found, log, alert and return `200`.
   - **Optional but recommended:** re-`GET /payments/{id}` to confirm the status, as defence in depth beyond the signature.
   - Apply the transition **forward-only** inside a DB transaction with `SELECT ... FOR UPDATE`:
     - `pending → completed`: set the booking to paid, then send the confirmation email outside the transaction or via an outbox.
     - `pending → failed`, `cancelled` or `expired`: mark the attempt closed and leave the link `open` so the customer can retry.
     - Ignore any transition out of a terminal state.
     - If amount or currency do not match, flag for manual review and do not confirm.
   - Return `200` within 30 s.
6. **Reconciliation job** (cron, every 10–15 minutes):
   - For attempts that have been `pending` for more than 40 minutes, call `GET /payments/{id}` and apply the result.
   - This covers dead-lettered webhooks. PayGrid also sends an email when retries run out.
7. **Refunds and cancellations:** there is no API for either. Handle them manually in the dashboard or via Briq, and record them in our DB by hand. Refund statuses produce no webhook.

### Environment variables (inferred)

- `PAYGRID_API_KEY` (sk_test or sk_live)
- `PAYGRID_BASE_URL=https://meet.briq.tz`
- `PAYGRID_WEBHOOK_SIGNING_KEY`

## 11. Questions for Briq/PayGrid

1. **Sandbox:** is test mode enabled for our account, so that `sk_test_*` payments work? Which base URL should we use (the same `https://meet.briq.tz`?), and what are the **test card numbers and test phone numbers** and their outcomes (success, decline, expire)?
2. **USD card payments:**
   - Are USD charges fully supported for **foreign-issued Visa and Mastercard**?
   - Which card brands are accepted (Amex? UnionPay?), and is 3-D Secure enforced?
   - What does the hosted page show the customer: USD, or TZS converted?
3. **Settlement and FX:**
   - Does a USD payment settle in USD or get converted to TZS?
   - At what rate, and who bears the FX spread?
   - Can we hold a USD balance and pay out to a USD bank account? (Payouts are documented as TZS only.)
4. **Amount format:** for USD, is `amount` in major units with decimals (`125.50`) or in cents? What precision and rounding applies, and what are the minimum and maximum per transaction (`TRANSACTION_LIMIT_EXCEEDED` thresholds) for card USD and for mobile TZS?
5. **Is the 2% fee the same for international USD cards?** Are there extra cross-border or FX fees, chargeback fees, or refund fees?
6. **Payment link lifetime:**
   - Can the hosted card `payment_url` live longer than about 30 minutes (for example 24 hours or 7 days)?
   - Is there an API for dashboard "Payment links" or shop links?
   - Do dashboard links fire the same webhooks and carry our reference and metadata?
7. **Refunds:** how are full and partial refunds initiated (dashboard only?), for which methods, and how long do card refunds take? Will refund webhooks or an API be added?
8. **Cancellation:** can we cancel a pending payment, for example when staff void a link?
9. **Reference:** what is the max length and character set? Is there a lookup or filter by `reference` on `GET /api/v1/payments`?
10. **Metadata:** what size and type limits apply? Is it returned on `GET /payments/{id}`?
11. **Customer phone and address for card payments:** are any formats accepted? Is `country` ISO-2? Can `state` and `postcode` be placeholders for countries without them? Does PayGrid always email and SMS the `payment_url` to the customer, and can that be disabled so our own branded email is the only one?
12. **Webhook signing key:** how is it provisioned and rotated (we need a rotation procedure, ideally with two active keys)? Is it per environment (test vs live)?
13. **Webhook source IPs:** is there a published list for allow-listing? Do you support IP allow-listing for our outbound API calls?
14. **Rate limit:** can it go above 60 requests per minute per key? Which `X-RateLimit-*` headers are returned exactly?
15. **Mobile money for foreign or USD payments:** what does `type: "mobile"` with `currency: "USD"` actually do with Tanzanian wallets? Do we need to send TZS for mobile money?
16. **Chargebacks:** what is the process, the timelines, and the notification method (email, dashboard, webhook)?
17. **Onboarding:** which KYB documents does a Zanzibar tour operator need? Is the travel or tourism category accepted for card acquiring, and is there a rolling reserve (Terms §8 allows reserves)?
18. **SDK:** the marketing site mentions "our SDK". Is there an official Node/TypeScript SDK? None was found on npm or GitHub.
19. **Event ordering:** can a late `payment.expired` ever arrive after `payment.completed` for the same payment? Can a payment marked `expired` at about 30 minutes still complete on the provider page (which "may allow up to 60 minutes")? If so, does PayGrid send `payment.completed` later?
