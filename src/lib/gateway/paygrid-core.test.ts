import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildCreatePaymentBody,
  customerMessage,
  fromPaygridAmount,
  isRetryable,
  mapPaygridStatus,
  paygridHeaders,
  parseEnvelope,
  parseVerifiedEvent,
  signWebhook,
  splitName,
  toPaygridAmount,
  verifyWebhookSignature,
} from "./paygrid-core";
import type { CheckoutInput } from "./types";

const KEY = "whsec_test_key";
const BODY = JSON.stringify({
  version: "1.0",
  event: "payment.completed",
  event_id: "d4f8a1b2-3c4d-5e6f-7a8b-9c0d1e2f3a4b",
  transaction_id: "f5d238bd-f8ab-4379-9832-0f1ce6d65cbe",
  merchant_reference: "WA12-ABCDEFGH-1",
  data: { amount: 60, currency: "USD", status: "completed", previous_status: "pending", payment_type: "card", provider_reference: "EXT-1" },
  timestamp: "2026-06-09T12:54:06Z",
});

describe("webhook signature", () => {
  const now = 1_780_000_000_000;
  const ts = String(now / 1000);

  it("matches the documented algorithm: sha256=hex(HMAC(key, `${ts}.${body}`))", () => {
    const expected = "sha256=" + createHmac("sha256", KEY).update(`${ts}.${BODY}`).digest("hex");
    expect(signWebhook(BODY, ts, KEY)).toBe(expected);
  });

  it("accepts a valid signature", () => {
    expect(verifyWebhookSignature(BODY, ts, signWebhook(BODY, ts, KEY), KEY, now)).toEqual({ ok: true });
  });

  it("rejects a tampered body", () => {
    const sig = signWebhook(BODY, ts, KEY);
    const tampered = BODY.replace('"amount":60', '"amount":6000');
    expect(verifyWebhookSignature(tampered, ts, sig, KEY, now)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a wrong key", () => {
    expect(verifyWebhookSignature(BODY, ts, signWebhook(BODY, ts, "other"), KEY, now)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects stale and future timestamps (±5 min window)", () => {
    const old = String(now / 1000 - 301);
    expect(verifyWebhookSignature(BODY, old, signWebhook(BODY, old, KEY), KEY, now)).toEqual({ ok: false, reason: "stale_timestamp" });
    const future = String(now / 1000 + 301);
    expect(verifyWebhookSignature(BODY, future, signWebhook(BODY, future, KEY), KEY, now)).toEqual({ ok: false, reason: "stale_timestamp" });
    const edge = String(now / 1000 - 299);
    expect(verifyWebhookSignature(BODY, edge, signWebhook(BODY, edge, KEY), KEY, now)).toEqual({ ok: true });
  });

  it("rejects missing headers, malformed signatures and a missing secret", () => {
    expect(verifyWebhookSignature(BODY, null, "sha256=00", KEY, now)).toEqual({ ok: false, reason: "missing_headers" });
    expect(verifyWebhookSignature(BODY, ts, "md5=abc", KEY, now)).toEqual({ ok: false, reason: "missing_headers" });
    expect(verifyWebhookSignature(BODY, ts, "sha256=zz", KEY, now)).toEqual({ ok: false, reason: "bad_signature" });
    expect(verifyWebhookSignature(BODY, ts, signWebhook(BODY, ts, KEY), undefined, now)).toEqual({ ok: false, reason: "no_secret" });
    expect(verifyWebhookSignature(BODY, "abc", signWebhook(BODY, "abc", KEY), KEY, now)).toEqual({ ok: false, reason: "stale_timestamp" });
  });
});

describe("amount conversion", () => {
  it("defaults to major units for USD", () => {
    expect(toPaygridAmount(60, "USD")).toBe(60);
    expect(toPaygridAmount(125.5, "USD", "major")).toBe(125.5);
    expect(fromPaygridAmount(60, "USD", "major")).toBe(60);
    expect(fromPaygridAmount("125.50", "USD", "major")).toBe(125.5);
  });
  it("supports minor units when configured", () => {
    expect(toPaygridAmount(125.5, "USD", "minor")).toBe(12550);
    expect(fromPaygridAmount(12550, "USD", "minor")).toBe(125.5);
  });
  it("always sends whole shillings for TZS", () => {
    expect(toPaygridAmount(5000, "TZS", "minor")).toBe(5000);
    expect(fromPaygridAmount(5000, "TZS", "minor")).toBe(5000);
  });
  it("returns null for garbage", () => {
    expect(fromPaygridAmount(undefined, "USD")).toBeNull();
    expect(fromPaygridAmount("abc", "USD")).toBeNull();
  });
});

describe("status mapping", () => {
  it.each([
    ["pending", "pending"],
    ["processing", "pending"],
    ["completed", "completed"],
    ["COMPLETED", "completed"],
    ["failed", "failed"],
    ["cancelled", "cancelled"],
    ["expired", "expired"],
    ["refunded", "unknown"],
    ["partially_refunded", "unknown"],
    ["weird", "unknown"],
    [undefined, "unknown"],
  ])("%s → %s", (input, out) => {
    expect(mapPaygridStatus(input)).toBe(out);
  });
});

describe("request building", () => {
  const input: CheckoutInput = {
    method: "card",
    reference: "WA12-ABCDEFGH-1",
    idempotencyKey: "wa-abc-1",
    amount: 60,
    currency: "usd",
    customer: {
      firstname: "Jane",
      lastname: "Smith",
      email: "jane@example.co.uk",
      phone: "447700900123",
      address: "1 High Street",
      city: "London",
      state: "London",
      postcode: "SW1A 1AA",
      country: "gb",
    },
    returnUrl: "https://example.com/pay/return?token=t",
    cancelUrl: "https://example.com/pay/cancel?token=t",
    webhookUrl: "https://example.com/api/payments/paygrid/webhook",
    metadata: { booking_ref: "WA-2026-0001", attempt: 1 },
  };

  it("builds a hosted card payment with billing address and URLs", () => {
    expect(buildCreatePaymentBody(input, "major")).toEqual({
      amount: 60,
      currency: "USD",
      type: "card",
      phone: "447700900123",
      reference: "WA12-ABCDEFGH-1",
      webhook_url: "https://example.com/api/payments/paygrid/webhook",
      metadata: { booking_ref: "WA-2026-0001", attempt: 1 },
      customer: {
        firstname: "Jane",
        lastname: "Smith",
        email: "jane@example.co.uk",
        address: "1 High Street",
        city: "London",
        state: "London",
        postcode: "SW1A 1AA",
        country: "GB",
      },
      redirect_url: "https://example.com/pay/return?token=t",
      cancel_url: "https://example.com/pay/cancel?token=t",
    });
  });

  it("builds a mobile money push without address or redirect URLs", () => {
    const body = buildCreatePaymentBody({ ...input, method: "mobile", currency: "TZS", amount: 150000, customer: { ...input.customer, phone: "255712345678" } });
    expect(body.type).toBe("mobile");
    expect(body.amount).toBe(150000);
    expect(body.customer).toEqual({ firstname: "Jane", lastname: "Smith", email: "jane@example.co.uk" });
    expect(body).not.toHaveProperty("redirect_url");
    expect(body).not.toHaveProperty("cancel_url");
  });

  it("sends bearer auth and the idempotency key", () => {
    expect(paygridHeaders("sk_test_x", { idempotencyKey: "k1", json: true })).toEqual({
      Authorization: "Bearer sk_test_x",
      Accept: "application/json",
      "Content-Type": "application/json",
      "Idempotency-Key": "k1",
    });
    expect(paygridHeaders("sk_test_x")).not.toHaveProperty("Idempotency-Key");
  });

  it("splits names", () => {
    expect(splitName("Jane Mary Smith")).toEqual({ firstname: "Jane Mary", lastname: "Smith" });
    expect(splitName("Cher")).toEqual({ firstname: "Cher", lastname: "Cher" });
    expect(splitName("  ")).toEqual({ firstname: "Guest", lastname: "Guest" });
  });
});

describe("responses and events", () => {
  it("parses success and error envelopes", () => {
    const ok = parseEnvelope(201, { status: "success", code: 201, data: { id: "x", status: "pending" } });
    expect(ok.ok).toBe(true);
    expect(ok.data?.id).toBe("x");
    const dup = parseEnvelope(409, { status: "error", code: 409, error_code: "DUPLICATE_REFERENCE", details: { existing_transaction_id: "y" } });
    expect(dup.ok).toBe(false);
    expect(dup.errorCode).toBe("DUPLICATE_REFERENCE");
    expect(parseEnvelope(200, { status: "error" }).ok).toBe(false);
  });

  it("classifies retryable errors and customer messages", () => {
    expect(isRetryable(0)).toBe(true);
    expect(isRetryable(429)).toBe(true);
    expect(isRetryable(502)).toBe(true);
    expect(isRetryable(400)).toBe(false);
    expect(customerMessage(parseEnvelope(402, { status: "error", error_code: "PAYMENT_DECLINED" }))).toMatch(/declined/);
    expect(customerMessage(parseEnvelope(401, { status: "error", error_code: "invalid_api_key" }))).toMatch(/contact us/);
  });

  it("parses webhook events (never trusting status) and test events", () => {
    const e = parseVerifiedEvent(BODY);
    expect(e.valid && e.eventId).toBe("d4f8a1b2-3c4d-5e6f-7a8b-9c0d1e2f3a4b");
    expect(e.valid && e.providerPaymentId).toBe("f5d238bd-f8ab-4379-9832-0f1ce6d65cbe");
    expect(e.valid && e.reference).toBe("WA12-ABCDEFGH-1");
    const t = parseVerifiedEvent(JSON.stringify({ event: "webhook.test", transaction_id: "00000000-0000-0000-0000-000000000000", merchant_reference: "", data: { status: "test" } }));
    expect(t.valid && t.isTest).toBe(true);
    expect(t.valid && t.reference).toBeNull();
    expect(parseVerifiedEvent("not json").valid).toBe(false);
  });
});
