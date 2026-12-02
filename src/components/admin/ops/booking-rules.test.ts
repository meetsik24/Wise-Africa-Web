import { describe, expect, it } from "vitest";
import { balanceDue, confirmedPriceError, statusChangeError, transitionOptions } from "./booking-rules";

describe("statusChangeError", () => {
  it("blocks statuses that need a confirmed price", () => {
    const b = { status: "pending_review" as const, confirmedTotal: null, amountPaid: "0" };
    expect(statusChangeError(b, "awaiting_payment")).toMatch(/Confirm the final price/);
    expect(statusChangeError({ ...b, confirmedTotal: "500" }, "awaiting_payment")).toBeNull();
  });
  it("blocks transitions not in the map", () => {
    expect(statusChangeError({ status: "new_inquiry", confirmedTotal: "100", amountPaid: "0" }, "completed")).toMatch(
      /Cannot move/,
    );
  });
  it("requires recorded payments for payment states", () => {
    const b = { status: "awaiting_payment" as const, confirmedTotal: "500", amountPaid: "0" };
    expect(statusChangeError(b, "partially_paid")).toMatch(/Record the payment/);
    expect(statusChangeError({ ...b, amountPaid: "100" }, "partially_paid")).toBeNull();
    expect(statusChangeError({ ...b, amountPaid: "100" }, "payment_received")).toMatch(/does not cover/);
    expect(statusChangeError({ ...b, amountPaid: "500" }, "payment_received")).toBeNull();
  });
  it("allows cancelling without a price", () => {
    expect(statusChangeError({ status: "new_inquiry", confirmedTotal: null, amountPaid: "0" }, "cancelled")).toBeNull();
  });
  it("lists only mapped transitions", () => {
    const opts = transitionOptions({ status: "new_inquiry", confirmedTotal: null, amountPaid: "0" });
    expect(opts.map((o) => o.to)).toEqual(["pending_review", "awaiting_customer_confirmation", "cancelled"]);
  });
});

describe("confirmedPriceError / balanceDue", () => {
  it("validates price", () => {
    expect(confirmedPriceError(0, "0", "pending_review")).toBeTruthy();
    expect(confirmedPriceError(100, "150", "partially_paid")).toMatch(/less than the amount/);
    expect(confirmedPriceError(100, "0", "cancelled")).toBeTruthy();
    expect(confirmedPriceError(100, "0", "pending_review")).toBeNull();
  });
  it("computes balance", () => {
    expect(balanceDue({ confirmedTotal: null, amountPaid: "0" })).toBeNull();
    expect(balanceDue({ confirmedTotal: "500", amountPaid: "120.5" })).toBe(379.5);
    expect(balanceDue({ confirmedTotal: "500", amountPaid: "600" })).toBe(0);
  });
});
