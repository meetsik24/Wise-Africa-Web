import { describe, expect, it } from "vitest";
import { buildOrder, customerError, isPesapalUrl, parseIpn, parseStatus, pesapalEnv, pesapalError } from "./pesapal-core";

const ID = "67692c7d-0eb5-4be4-8ef2-d97d8f2de381";
const base = { order_tracking_id: ID, amount: 10, currency: "USD", merchant_reference: "WA1-ABCDEFGH-1", confirmation_code: "", payment_method: "", error: { code: null }, status: "200" };

describe("pesapal", () => {
  it("only uses real money for the exact word live", () => {
    expect(pesapalEnv("live")).toBe("live");
    expect(pesapalEnv(" LIVE ")).toBe("live");
    for (const v of [undefined, "", "production", "sandbox", "true"]) expect(pesapalEnv(v)).toBe("sandbox");
  });

  it("treats status 500 in an HTTP 200 answer as an error", () => {
    expect(pesapalError(200, { status: "500", error: { code: "invalid_consumer_key_or_secret_provided", message: "" } })?.code).toBe("invalid_consumer_key_or_secret_provided");
    expect(pesapalError(200, { status: "200", error: null })).toBeNull();
    expect(pesapalError(0, null)?.code).toBe("HTTP_0");
  });

  it("maps order states", () => {
    const state = (body: object, http = 200) => {
      const r = parseStatus(ID, http, body);
      return r.ok ? r.state : "error";
    };
    expect(state({ ...base, status_code: 1 })).toBe("completed");
    expect(state({ ...base, status_code: 2 })).toBe("failed");
    expect(state({ ...base, status_code: 3 })).toBe("failed");
    expect(state({ ...base, status_code: 0 })).toBe("pending");
    expect(state({ ...base, status_code: 9 })).toBe("unknown");
    expect(state({ ...base })).toBe("unknown");
    expect(state({ ...base, status_code: 0, status: "500", error: { code: "payment_details_not_found", message: "Pending Payment" } })).toBe("pending");
    // an error must never count as paid
    expect(state({ ...base, status_code: 1, status: "500", error: { code: "api_error" } })).toBe("error");
    expect(state({ ...base, status_code: 1 }, 500)).toBe("error");
    expect(state({ ...base, status_code: 1, order_tracking_id: "00000000-0eb5-4be4-8ef2-d97d8f2de381" })).toBe("error");
  });

  it("marks reversals and reads amount and reference", () => {
    const r = parseStatus(ID, 200, { ...base, status_code: 3, confirmation_code: "ABC", payment_method: "Visa" });
    expect(r).toMatchObject({ ok: true, reversed: true, amount: 10, currency: "USD", providerReference: "ABC", channel: "Visa" });
  });

  it("builds an order with a numeric amount", () => {
    const o = buildOrder(
      {
        method: "online", reference: "WA1-ABCDEFGH-1", idempotencyKey: "k", amount: 60, currency: "USD",
        customer: { firstname: "A", lastname: "B", email: "a@example.com", phone: "255712345678" },
        returnUrl: "https://x.test/r", cancelUrl: "https://x.test/c", webhookUrl: "https://x.test/i", metadata: { booking_ref: "WTT-1" },
      },
      "ipn",
    );
    expect(o).toMatchObject({ id: "WA1-ABCDEFGH-1", amount: 60, currency: "USD", notification_id: "ipn", description: "WiseAfrica booking WTT-1" });
  });

  it("reads notifications in either letter case and rejects bad ids", () => {
    expect(parseIpn({ OrderTrackingId: ID, OrderMerchantReference: "WA1-1", OrderNotificationType: "IPNCHANGE" })).toEqual({ trackingId: ID, reference: "WA1-1", type: "IPNCHANGE" });
    expect(parseIpn({ orderTrackingId: ID }).trackingId).toBe(ID);
    expect(parseIpn({ OrderTrackingId: "1 or 1=1" }).trackingId).toBeNull();
  });

  it("only redirects customers to pesapal.com", () => {
    expect(isPesapalUrl("https://pay.pesapal.com/iframe/x")).toBe(true);
    for (const u of [null, "http://pay.pesapal.com/", "https://pesapal.com.evil.test/", "https://evilpesapal.com/", "javascript:alert(1)"]) expect(isPesapalUrl(u)).toBe(false);
  });

  it("never shows raw provider errors to customers", () => {
    expect(customerError("invalid_payment_currency")).toContain("currency");
    expect(customerError("whatever")).toContain("temporarily unavailable");
  });
});
