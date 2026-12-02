import { Badge, type Tone } from "@/components/admin/ui";
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE } from "@/lib/booking-status";
import type { BookingStatus, PackageStatus } from "@/db/schema";

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={BOOKING_STATUS_TONE[status]}>{BOOKING_STATUS_LABEL[status]}</Badge>;
}

const PKG: Record<PackageStatus, [string, Tone]> = {
  draft: ["Draft", "gray"],
  published: ["Published", "green"],
  unavailable: ["Unavailable", "amber"],
  archived: ["Archived", "red"],
};
export function PackageStatusBadge({ status }: { status: PackageStatus }) {
  const [l, t] = PKG[status];
  return <Badge tone={t}>{l}</Badge>;
}

const PAY: Record<string, Tone> = {
  pending: "amber",
  completed: "green",
  failed: "red",
  cancelled: "gray",
  refunded: "purple",
};
export function PaymentStatusBadge({ status }: { status: string }) {
  return <Badge tone={PAY[status] ?? "gray"}>{status[0].toUpperCase() + status.slice(1)}</Badge>;
}
