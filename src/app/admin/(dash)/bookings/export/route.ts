import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toCsv } from "@/lib/format";
import { audit } from "@/lib/server/common";
import { BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { listBookings, parseBookingFilters } from "@/components/admin/ops/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user.role, "bookings:view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const filters = parseBookingFilters(Object.fromEntries(req.nextUrl.searchParams.entries()));
  const { rows } = await listBookings(filters);
  const csv = toCsv(
    rows.map((b) => ({
      reference: b.reference,
      status: BOOKING_STATUS_LABEL[b.status],
      source: b.source,
      created_at: b.createdAt.toISOString(),
      customer: b.customerName,
      email: b.customerEmail,
      phone: b.customerPhone,
      package: b.packageName,
      kind: b.packageKind,
      booking_type: b.bookingType,
      travel_date: b.travelDate,
      adults: b.adults,
      children: b.children,
      guests: b.guests,
      pickup: b.pickupLocation,
      currency: b.currency,
      estimated_total: b.estimatedTotal,
      confirmed_total: b.confirmedTotal,
      amount_paid: b.amountPaid,
      assigned_to: b.assignedName,
    })),
    [
      "reference",
      "status",
      "source",
      "created_at",
      "customer",
      "email",
      "phone",
      "package",
      "kind",
      "booking_type",
      "travel_date",
      "adults",
      "children",
      "guests",
      "pickup",
      "currency",
      "estimated_total",
      "confirmed_total",
      "amount_paid",
      "assigned_to",
    ],
  );
  await audit(user.id, "booking.export", "booking", null, { filters, count: rows.length });
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wiseafrica-bookings-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
