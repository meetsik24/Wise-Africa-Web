/**
 * Pure booking lifecycle rules used by the OPS server actions and UI (no DB, unit tested).
 * Safari brief section 9: a booking is only a quotation once staff have confirmed the final price.
 */
import type { BookingStatus } from "@/db/schema";
import { BOOKING_STATUS_LABEL, BOOKING_TRANSITIONS, REQUIRES_CONFIRMED_PRICE, canTransition } from "@/lib/booking-status";
import { toNumber } from "@/lib/pricing";

export interface BookingStateLike {
  status: BookingStatus;
  confirmedTotal: string | number | null;
  amountPaid: string | number | null;
}

export function hasConfirmedPrice(b: Pick<BookingStateLike, "confirmedTotal">): boolean {
  const n = toNumber(b.confirmedTotal);
  return n !== null && n > 0;
}

/** Why a manual status change is not allowed, or null when it is. */
export function statusChangeError(b: BookingStateLike, to: BookingStatus): string | null {
  if (b.status === to) return "The booking already has that status.";
  if (!canTransition(b.status, to)) {
    return `Cannot move from ${BOOKING_STATUS_LABEL[b.status]} to ${BOOKING_STATUS_LABEL[to]}.`;
  }
  if (REQUIRES_CONFIRMED_PRICE.includes(to) && !hasConfirmedPrice(b)) {
    return `Confirm the final price before moving the booking to ${BOOKING_STATUS_LABEL[to]}.`;
  }
  const paid = toNumber(b.amountPaid) ?? 0;
  const total = toNumber(b.confirmedTotal) ?? 0;
  if (to === "partially_paid" && paid <= 0) {
    return "No verified payment has been recorded yet. Record the payment first.";
  }
  if (to === "payment_received" && paid + 0.005 < total) {
    return "The amount paid does not cover the confirmed total yet. Record the payment first.";
  }
  if (to === "refunded" && paid <= 0) {
    return "Nothing has been paid on this booking, so it cannot be refunded. Cancel it instead.";
  }
  return null;
}

/** Transition options for the UI with a reason when blocked. */
export function transitionOptions(b: BookingStateLike): { to: BookingStatus; label: string; blocked: string | null }[] {
  return (BOOKING_TRANSITIONS[b.status] ?? []).map((to) => ({
    to,
    label: BOOKING_STATUS_LABEL[to],
    blocked: statusChangeError(b, to),
  }));
}

/** Validate a new confirmed final price. */
export function confirmedPriceError(
  amount: number,
  amountPaid: string | number | null,
  status: BookingStatus,
): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return "Enter a final price greater than zero.";
  if (["completed", "cancelled", "refunded"].includes(status)) {
    return "The price of a completed, cancelled or refunded booking cannot be changed.";
  }
  const paid = toNumber(amountPaid) ?? 0;
  if (amount + 0.005 < paid) return "The confirmed total cannot be less than the amount already paid.";
  return null;
}

/** Outstanding balance; null when there is no confirmed price yet. */
export function balanceDue(b: Pick<BookingStateLike, "confirmedTotal" | "amountPaid">): number | null {
  const total = toNumber(b.confirmedTotal);
  if (total === null) return null;
  return Math.max(0, Math.round((total - (toNumber(b.amountPaid) ?? 0)) * 100) / 100);
}
