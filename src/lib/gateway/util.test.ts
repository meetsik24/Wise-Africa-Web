import { describe, expect, it } from "vitest";
import {
  constantTimeEqual,
  isValidPublicToken,
  newOrderId,
  newPublicToken,
  normalizePhone,
  sameAmount,
  statusAfterRefund,
  suggestedLinkAmount,
  toCents,
} from "./util";

describe("phone normalisation", () => {
  it.each([
    ["0712345678", "255712345678"],
    ["712345678", "255712345678"],
    ["255712345678", "255712345678"],
    ["+255 712 345 678", "255712345678"],
    ["+44 7700 900123", "447700900123"],
    ["0044 7700 900123", "447700900123"],
    ["(0)7700-900", null],
    ["", null],
    [null, null],
  ])("%s → %s", (input, out) => {
    expect(normalizePhone(input as string | null)).toBe(out);
  });
});

describe("ids and tokens", () => {
  it("creates url-safe 32-byte public tokens", () => {
    const t = newPublicToken();
    expect(t).toHaveLength(43);
    expect(isValidPublicToken(t)).toBe(true);
    expect(newPublicToken()).not.toBe(t);
    expect(isValidPublicToken("short")).toBe(false);
    expect(isValidPublicToken("a".repeat(42) + "/")).toBe(false);
  });
  it("creates short unique order ids", () => {
    const id = newOrderId(1234);
    expect(id).toMatch(/^WA1234-[A-Z2-9]{8}$/);
    expect(id.length).toBeLessThanOrEqual(30);
  });
  it("compares secrets in constant time", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
    expect(constantTimeEqual("", "")).toBe(false);
    expect(constantTimeEqual(undefined, "x")).toBe(false);
  });
});

describe("money", () => {
  it("compares in cents", () => {
    expect(toCents("60.00")).toBe(6000);
    expect(sameAmount("60.00", 60)).toBe(true);
    expect(sameAmount("0.1", 0.1)).toBe(true);
    expect(sameAmount("60.01", 60)).toBe(false);
    expect(sameAmount("abc", 60)).toBe(false);
  });
  it("suggests the deposit first, then the balance", () => {
    expect(suggestedLinkAmount({ confirmedTotal: 200, amountPaid: 0, depositPercent: 30 })).toBe(60);
    expect(suggestedLinkAmount({ confirmedTotal: 200, amountPaid: 60, depositPercent: 30 })).toBe(140);
    expect(suggestedLinkAmount({ confirmedTotal: 199.5, amountPaid: 0, depositPercent: 30 })).toBe(60); // ceil(59.85)
    expect(suggestedLinkAmount({ confirmedTotal: 199.5, amountPaid: 60, depositPercent: 30 })).toBe(139); // whole units only
    expect(suggestedLinkAmount({ confirmedTotal: 200, amountPaid: 0, depositPercent: 30, openLinksTotal: 60 })).toBe(140);
    expect(suggestedLinkAmount({ confirmedTotal: 200, amountPaid: 200, depositPercent: 30 })).toBe(0);
    expect(suggestedLinkAmount({ confirmedTotal: 200, amountPaid: 0, depositPercent: 0 })).toBe(200);
  });
  it("moves booking status back after refunds", () => {
    expect(statusAfterRefund("payment_received", 200, 0)).toBe("refunded");
    expect(statusAfterRefund("payment_received", 200, 140)).toBe("partially_paid");
    expect(statusAfterRefund("confirmed", 200, 140)).toBe("confirmed");
    expect(statusAfterRefund("partially_paid", 200, 30)).toBe("partially_paid");
  });
});
