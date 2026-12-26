import { writeFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/server/common", () => ({ getSettings: vi.fn() }));
vi.mock("@/components/admin/ops/booking-table", () => ({ KIND_LABEL: { safari: "Safari", zanzibar_tour: "Zanzibar tour" } }));

const { buildBookingPdf } = await import("./booking-pdf");

const settings = {
  companyName: "WiseAfrica Travel & Tours",
  tagline: "Zanzibar tours & Tanzania safaris",
  phone: "+255 700 000 000",
  whatsapp: "+255 700 000 001",
  email: "info@example.com",
  salesEmail: null,
  address: "Old Custom House, Mizingani Road, Stone Town",
  mapUrl: null,
  officeHours: null,
  socials: {},
  currency: "USD",
  bookingTerms: "Prices shown are indicative starting prices. Your final price is confirmed after checking dates and guests.",
  cancellationPolicy: "Free cancellation up to 48 hours before the tour.",
  paymentTerms: "30% deposit to confirm — balance on the day.",
  depositPercent: 30,
};

function order(overrides: Record<string, unknown> = {}) {
  return {
    b: {
      id: 7,
      reference: "WA-2026-0007",
      status: "pending_review",
      packageName: "Safari Blue — full day sandbank, snorkelling & seafood lunch",
      bookingType: "shared",
      travelDate: "2026-12-20",
      guests: 3,
      adults: 2,
      children: 1,
      pickupLocation: "Hotel in Stone Town",
      specialRequests: "Vegetarian lunch for one guest.\nChild is 6 years old.",
      unitPrice: "65.00",
      priceBasis: "per_person",
      estimatedTotal: "195.00",
      confirmedTotal: null,
      amountPaid: "0",
      currency: "USD",
      ...overrides,
    },
    c: { name: "Zoë Müller 李", email: "zoe@example.com", phone: "+49 111", whatsapp: null, country: "Germany" },
    kind: "zanzibar_tour",
    durationLabel: "Full day",
    settings,
  } as unknown as Parameters<typeof buildBookingPdf>[0];
}

describe("buildBookingPdf", () => {
  it("builds a valid PDF, even with characters the built-in font can't draw", async () => {
    const bytes = await buildBookingPdf(order());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getTitle()).toBe("Booking order WA-2026-0007");
    if (process.env.BOOKING_PDF_OUT) await writeFile(process.env.BOOKING_PDF_OUT, bytes);
  });

  it("adds pages for very long requests", async () => {
    const bytes = await buildBookingPdf(order({ specialRequests: "Please note: ".repeat(900), confirmedTotal: "180.00" }));
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });
});
