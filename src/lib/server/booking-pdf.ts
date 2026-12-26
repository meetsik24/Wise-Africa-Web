import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { db } from "@/db";
import { bookings, customers, packages } from "@/db/schema";
import { getSettings } from "@/lib/server/common";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/pricing";
import { BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { KIND_LABEL } from "@/components/admin/ops/booking-table";
import { balanceDue, hasConfirmedPrice } from "@/components/admin/ops/booking-rules";

export async function loadBookingOrder(id: number) {
  const [[row], settings] = await Promise.all([
    db
      .select({ b: bookings, c: customers, kind: packages.kind, durationLabel: packages.durationLabel })
      .from(bookings)
      .innerJoin(customers, eq(customers.id, bookings.customerId))
      .leftJoin(packages, eq(packages.id, bookings.packageId))
      .where(eq(bookings.id, id))
      .limit(1),
    getSettings(),
  ]);
  return row ? { ...row, settings } : null;
}

type Order = NonNullable<Awaited<ReturnType<typeof loadBookingOrder>>>;

const NAVY = rgb(0.06, 0.13, 0.27);
const TEXT = rgb(0.1, 0.12, 0.16);
const MUTED = rgb(0.4, 0.44, 0.5);
const LINE = rgb(0.85, 0.87, 0.9);
const AMBER_BG = rgb(1, 0.97, 0.88);
const AMBER = rgb(0.47, 0.3, 0.02);

/** A4 booking order PDF (customer order form). */
export async function buildBookingPdf({ b, c, kind, durationLabel, settings }: Order): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Booking order ${b.reference}`);
  doc.setAuthor(settings.companyName);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const W = 595.28;
  const H = 841.89;
  const M = 42;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  // Standard fonts only cover Latin-1 (WinAnsi): swap common punctuation, replace anything else with "?".
  const clean = (s: string, font: PDFFont) =>
    Array.from(
      s.replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/ /g, " "),
    )
      .map((ch) => {
        if (ch === "\n") return ch;
        try {
          font.widthOfTextAtSize(ch, 10);
          return ch;
        } catch {
          return "?";
        }
      })
      .join("");

  const ensure = (h: number) => {
    if (y - h < M) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };

  const text = (s: string, x: number, yy: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {}) => {
    const font = o.font ?? regular;
    page.drawText(clean(s, font), { x, y: yy, size: o.size ?? 10, font, color: o.color ?? TEXT });
  };
  const textRight = (s: string, xRight: number, yy: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> } = {}) => {
    const font = o.font ?? regular;
    const t = clean(s, font);
    page.drawText(t, { x: xRight - font.widthOfTextAtSize(t, o.size ?? 10), y: yy, size: o.size ?? 10, font, color: o.color ?? TEXT });
  };
  const wrap = (s: string, width: number, font: PDFFont, size: number): string[] => {
    const lines: string[] = [];
    for (const para of clean(s, font).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width) line = next;
        else {
          if (line) lines.push(line);
          line = word;
        }
      }
      lines.push(line);
    }
    return lines;
  };
  const paragraph = (s: string, x: number, width: number, size = 9, font = regular, color = TEXT) => {
    for (const l of wrap(s, width, font, size)) {
      ensure(size + 4);
      page.drawText(l, { x, y, size, font, color });
      y -= size + 4;
    }
  };
  const hr = (yy: number, thickness = 0.75, color = LINE, x1 = M, x2 = W - M) =>
    page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness, color });
  const heading = (s: string) => {
    ensure(30);
    text(s.toUpperCase(), M, y, { size: 8.5, font: bold, color: NAVY });
    y -= 14;
  };

  // ---- Letterhead
  try {
    const logo = await doc.embedPng(await readFile(path.join(process.cwd(), "public/brand/logo-mark.png")));
    page.drawImage(logo, { x: M, y: y - 44, width: 46, height: 46 });
  } catch {
    // logo is optional
  }
  text(settings.companyName, M + 56, y - 16, { size: 15, font: bold, color: NAVY });
  text(settings.tagline, M + 56, y - 31, { size: 9, color: MUTED });
  const contact = [
    settings.address,
    settings.phone ? `Tel: ${settings.phone}` : null,
    settings.whatsapp && settings.whatsapp !== settings.phone ? `WhatsApp: ${settings.whatsapp}` : null,
    settings.salesEmail || settings.email,
  ].filter((v): v is string => !!v);
  contact.forEach((l, i) => textRight(l, W - M, y - 8 - i * 12, { size: 8.5, color: MUTED }));
  y -= Math.max(56, 14 + contact.length * 12);
  hr(y, 2, NAVY);
  y -= 30;

  // ---- Title + reference
  text("Booking Order", M, y, { size: 20, font: bold, color: NAVY });
  textRight("Reference", W - M, y + 8, { size: 8.5, color: MUTED });
  textRight(b.reference, W - M, y - 8, { size: 14, font: bold, color: NAVY });
  y -= 18;
  text(`Issued ${formatDateTime(new Date())}`, M, y, { size: 9, color: MUTED });
  textRight(`Status: ${BOOKING_STATUS_LABEL[b.status]}`, W - M, y - 6, { size: 9, font: bold });
  y -= 34;

  // ---- Customer / Trip columns
  const colW = (W - 2 * M - 24) / 2;
  const fieldRows = (rows: [string, string][], x: number, startY: number) => {
    let yy = startY;
    for (const [label, value] of rows) {
      text(label, x, yy, { size: 9, color: MUTED });
      const lines = wrap(value, colW - 82, bold, 9.5);
      lines.forEach((l, i) => text(l, x + 82, yy - i * 12, { size: 9.5, font: bold }));
      yy -= Math.max(1, lines.length) * 12 + 5;
      hr(yy + 9, 0.5, LINE, x, x + colW);
    }
    return yy;
  };
  const customerRows: [string, string][] = [["Name", c.name]];
  if (c.country) customerRows.push(["Country", c.country]);
  if (c.email) customerRows.push(["Email", c.email]);
  if (c.phone) customerRows.push(["Phone", c.phone]);
  if (c.whatsapp && c.whatsapp !== c.phone) customerRows.push(["WhatsApp", c.whatsapp]);
  const guestsText = `${b.guests} (${b.adults} adult${b.adults === 1 ? "" : "s"}${b.children ? `, ${b.children} child${b.children === 1 ? "" : "ren"}` : ""})`;
  const tripRows: [string, string][] = [
    ["Travel date", formatDate(b.travelDate, { weekday: "long" })],
    ["Guests", guestsText],
    ["Tour type", b.bookingType === "private" ? "Private" : "Shared"],
    ["Pickup", b.pickupLocation || "-"],
  ];
  heading("Customer");
  const right = M + colW + 24;
  text("TRIP", right, y + 14, { size: 8.5, font: bold, color: NAVY });
  const y1 = fieldRows(customerRows, M, y);
  const y2 = fieldRows(tripRows, right, y);
  y = Math.min(y1, y2) - 20;

  // ---- Order table
  ensure(140);
  heading("Order");
  y -= 8;
  const cols = { desc: M + 8, unit: W - M - 170, qty: W - M - 90, amt: W - M - 8 };
  page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: NAVY });
  const white = rgb(1, 1, 1);
  text("Description", cols.desc, y, { size: 9, font: bold, color: white });
  textRight("Unit price", cols.unit, y, { size: 9, font: bold, color: white });
  textRight("Qty", cols.qty, y, { size: 9, font: bold, color: white });
  textRight("Amount", cols.amt, y, { size: 9, font: bold, color: white });
  y -= 24;
  const descLines = wrap(b.packageName, cols.unit - cols.desc - 90, bold, 10);
  descLines.forEach((l, i) => text(l, cols.desc, y - i * 13, { size: 10, font: bold }));
  const sub = [kind ? KIND_LABEL[kind] : null, durationLabel, b.bookingType === "private" ? "Private" : "Shared"].filter(Boolean).join(" - ");
  text(sub, cols.desc, y - descLines.length * 13, { size: 8.5, color: MUTED });
  textRight(b.unitPrice ? formatMoney(b.unitPrice, b.currency) : "On request", cols.unit, y, { size: 10 });
  if (b.unitPrice) textRight(b.priceBasis === "per_group" ? "per group" : "per person", cols.unit, y - 12, { size: 8, color: MUTED });
  textRight(String(b.priceBasis === "per_group" ? 1 : b.guests), cols.qty, y, { size: 10 });
  textRight(b.estimatedTotal ? formatMoney(b.estimatedTotal, b.currency) : "On request", cols.amt, y, { size: 10, font: bold });
  y -= descLines.length * 13 + 16;
  hr(y);
  y -= 20;

  // ---- Totals
  const confirmed = hasConfirmedPrice(b);
  const balance = balanceDue(b);
  const deposit = confirmed && settings.depositPercent ? (Number(b.confirmedTotal) * settings.depositPercent) / 100 : null;
  const tl = W - M - 230;
  const totalRow = (label: string, value: string, o: { strong?: boolean; lineAbove?: boolean } = {}) => {
    ensure(20);
    if (o.lineAbove) hr(y + 12, o.strong ? 1.5 : 0.75, o.strong ? NAVY : LINE, tl, W - M);
    text(label, tl, y, { size: o.strong ? 11 : 9.5, font: o.strong ? bold : regular, color: o.strong ? NAVY : MUTED });
    textRight(value, W - M, y, { size: o.strong ? 11 : 9.5, font: o.strong ? bold : regular, color: o.strong ? NAVY : TEXT });
    y -= o.strong ? 20 : 16;
  };
  totalRow("Estimated total", b.estimatedTotal ? formatMoney(b.estimatedTotal, b.currency) : "On request");
  totalRow("Confirmed total", confirmed ? formatMoney(b.confirmedTotal, b.currency) : "To be confirmed", { strong: true, lineAbove: true });
  if (deposit !== null) totalRow(`Deposit (${settings.depositPercent}%)`, formatMoney(deposit, b.currency));
  totalRow("Amount paid", formatMoney(b.amountPaid, b.currency));
  totalRow("Balance due", balance === null ? "-" : formatMoney(balance, b.currency), { lineAbove: true });

  if (!confirmed) {
    y -= 4;
    ensure(28);
    page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 22, color: AMBER_BG, borderColor: rgb(0.98, 0.8, 0.4), borderWidth: 0.75 });
    text(`The estimate is indicative. ${settings.companyName} confirms the final price before payment.`, M + 8, y, { size: 8.5, color: AMBER });
    y -= 30;
  }

  // ---- Requests + terms
  if (b.specialRequests) {
    y -= 10;
    heading("Customer requests");
    paragraph(b.specialRequests, M, W - 2 * M, 9.5);
  }
  const terms: [string, string][] = (
    [
      ["Payment terms", settings.paymentTerms],
      ["Booking terms", settings.bookingTerms],
      ["Cancellation policy", settings.cancellationPolicy],
    ] as [string, string][]
  ).filter(([, v]) => !!v?.trim());
  if (terms.length) {
    y -= 12;
    ensure(40);
    hr(y + 6);
    y -= 10;
    for (const [label, value] of terms) {
      ensure(30);
      text(label, M, y, { size: 9, font: bold });
      y -= 12;
      paragraph(value, M, W - 2 * M, 8.5, regular, MUTED);
      y -= 6;
    }
  }

  // ---- Signatures
  y -= 30;
  ensure(60);
  const sigW = (W - 2 * M - 48) / 2;
  hr(y, 0.75, MUTED, M, M + sigW);
  hr(y, 0.75, MUTED, W - M - sigW, W - M);
  text("Customer signature & date", M, y - 12, { size: 8.5, color: MUTED });
  text(`For ${settings.companyName}`, W - M - sigW, y - 12, { size: 8.5, color: MUTED });

  // ---- Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const f = clean(`${settings.companyName} - Booking ${b.reference} - Page ${i + 1} of ${pages.length}`, regular);
    p.drawText(f, { x: (W - regular.widthOfTextAtSize(f, 8)) / 2, y: 22, size: 8, font: regular, color: MUTED });
  });

  return doc.save();
}
