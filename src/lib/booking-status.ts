import type { BookingStatus } from "@/db/schema";

export const BOOKING_STATUSES: BookingStatus[] = [
  "new_inquiry",
  "pending_review",
  "awaiting_customer_confirmation",
  "awaiting_payment",
  "partially_paid",
  "payment_received",
  "confirmed",
  "in_progress",
  "completed",
  "cancelled",
  "refunded",
];

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  new_inquiry: "New Inquiry",
  pending_review: "Pending Review",
  awaiting_customer_confirmation: "Awaiting Customer Confirmation",
  awaiting_payment: "Awaiting Payment",
  partially_paid: "Partially Paid",
  payment_received: "Payment Received",
  confirmed: "Confirmed",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const BOOKING_STATUS_TONE: Record<BookingStatus, "gray" | "blue" | "amber" | "green" | "red" | "teal" | "purple"> = {
  new_inquiry: "blue",
  pending_review: "purple",
  awaiting_customer_confirmation: "amber",
  awaiting_payment: "amber",
  partially_paid: "amber",
  payment_received: "teal",
  confirmed: "green",
  in_progress: "teal",
  completed: "gray",
  cancelled: "red",
  refunded: "red",
};

/** Manual transitions staff may make. Payment states are normally set by verified payments. */
export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  new_inquiry: ["pending_review", "awaiting_customer_confirmation", "cancelled"],
  pending_review: ["awaiting_customer_confirmation", "awaiting_payment", "cancelled"],
  awaiting_customer_confirmation: ["awaiting_payment", "pending_review", "cancelled"],
  awaiting_payment: ["partially_paid", "payment_received", "awaiting_customer_confirmation", "cancelled"],
  partially_paid: ["payment_received", "confirmed", "cancelled", "refunded"],
  payment_received: ["confirmed", "cancelled", "refunded"],
  confirmed: ["in_progress", "cancelled", "refunded"],
  in_progress: ["completed"],
  completed: ["refunded"],
  cancelled: ["refunded", "pending_review"],
  refunded: [],
};

/** Statuses that require an admin-confirmed final price (safari brief section 9). */
export const REQUIRES_CONFIRMED_PRICE: BookingStatus[] = [
  "awaiting_payment",
  "partially_paid",
  "payment_received",
  "confirmed",
  "in_progress",
  "completed",
];

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return BOOKING_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Status a booking should move to after payments change, given confirmed total and amount paid. */
export function statusAfterPayment(
  current: BookingStatus,
  confirmedTotal: number,
  amountPaid: number,
): BookingStatus {
  if (["confirmed", "in_progress", "completed", "cancelled", "refunded"].includes(current)) return current;
  if (amountPaid <= 0) return current;
  if (amountPaid + 0.005 >= confirmedTotal) return "payment_received";
  return "partially_paid";
}
