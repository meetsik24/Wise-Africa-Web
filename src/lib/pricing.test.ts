import { describe, expect, it } from "vitest";
import {
  canPublish,
  estimateTotal,
  formatPriceOption,
  getDisplayPrices,
  headlinePrice,
  isOptionValid,
  type PriceOptionLike,
} from "./pricing";
import { canTransition, statusAfterPayment } from "./booking-status";
import { can } from "./permissions";

const shared: PriceOptionLike = {
  bookingType: "shared",
  priceAmount: "480.00",
  currency: "USD",
  priceBasis: "per_person",
  minimumGuests: 2,
};
const privOnRequest: PriceOptionLike = {
  bookingType: "private",
  priceAmount: null,
  currency: "USD",
  priceBasis: "per_group",
  minimumGuests: 1,
};

describe("formatPriceOption", () => {
  it("shows From USD per person with minimum guests", () => {
    const d = formatPriceOption(shared);
    expect(d.priceText).toBe("From USD 480 per person");
    expect(d.guestsText).toBe("Minimum 2 guests");
    expect(d.priceOnRequest).toBe(false);
  });
  it("keeps cents for chart prices like 71.50", () => {
    expect(formatPriceOption({ ...shared, priceAmount: "71.5", minimumGuests: 1 }).priceText).toBe(
      "From USD 71.50 per person",
    );
  });
  it("shows group wording for per_group", () => {
    const d = formatPriceOption({ ...shared, bookingType: "private", priceAmount: 900, priceBasis: "per_group" });
    expect(d.priceText).toBe("From USD 900 for the group");
    expect(d.basisText).toBe("price for the group");
  });
  it("shows Price on Request when no amount", () => {
    expect(formatPriceOption(privOnRequest).priceText).toBe("Price on Request");
  });
});

describe("getDisplayPrices", () => {
  it("returns shared and private separately", () => {
    const r = getDisplayPrices([shared, privOnRequest], "2026-12-01");
    expect(r.shared?.priceText).toBe("From USD 480 per person");
    expect(r.private?.priceText).toBe("Price on Request");
  });
  it("ignores expired or inactive options", () => {
    const expired = { ...shared, validTo: "2026-01-01" };
    const inactive = { ...shared, active: false };
    expect(getDisplayPrices([expired, inactive], "2026-12-01").shared).toBeNull();
  });
  it("headline prefers a priced shared option", () => {
    expect(headlinePrice([privOnRequest, shared], "2026-12-01")?.priceText).toBe("From USD 480 per person");
  });
});

describe("validity", () => {
  it("respects valid_from/valid_to inclusive", () => {
    const o = { ...shared, validFrom: "2026-12-01", validTo: "2026-12-31" };
    expect(isOptionValid(o, "2026-12-01")).toBe(true);
    expect(isOptionValid(o, "2026-12-31")).toBe(true);
    expect(isOptionValid(o, "2027-01-01")).toBe(false);
    expect(isOptionValid(o, "2026-11-30")).toBe(false);
  });
});

describe("estimateTotal", () => {
  it("bills at least the minimum guests for per-person", () => {
    expect(estimateTotal(shared, 1, "2026-12-01")).toBe(960);
    expect(estimateTotal(shared, 3, "2026-12-01")).toBe(1440);
  });
  it("uses the group price for per_group", () => {
    expect(estimateTotal({ ...shared, priceBasis: "per_group", priceAmount: 1000 }, 5, "2026-12-01")).toBe(1000);
  });
  it("is null for price on request", () => {
    expect(estimateTotal(privOnRequest, 2, "2026-12-01")).toBeNull();
  });
});

describe("canPublish", () => {
  it("requires name, destination, duration and a valid price", () => {
    const r = canPublish({ name: "", destination: "", durationLabel: "", priceOptions: [privOnRequest] });
    expect(r.ok).toBe(false);
    expect(r.errors).toHaveLength(4);
  });
  it("passes for a complete package", () => {
    const r = canPublish(
      { name: "Mikumi Safari", destination: "Mikumi", durationLabel: "2 Days / 1 Night", priceOptions: [shared] },
      "2026-12-01",
    );
    expect(r).toEqual({ ok: true, errors: [] });
  });
});

describe("booking status + permissions", () => {
  it("limits transitions", () => {
    expect(canTransition("new_inquiry", "pending_review")).toBe(true);
    expect(canTransition("new_inquiry", "completed")).toBe(false);
  });
  it("computes status after payment", () => {
    expect(statusAfterPayment("awaiting_payment", 100, 40)).toBe("partially_paid");
    expect(statusAfterPayment("partially_paid", 100, 100)).toBe("payment_received");
    expect(statusAfterPayment("confirmed", 100, 100)).toBe("confirmed");
  });
  it("enforces role permissions", () => {
    expect(can("super_admin", "staff:manage")).toBe(true);
    expect(can("manager", "staff:manage")).toBe(false);
    expect(can("sales", "packages:edit")).toBe(false);
    expect(can("accountant", "payments:record")).toBe(true);
  });
});
