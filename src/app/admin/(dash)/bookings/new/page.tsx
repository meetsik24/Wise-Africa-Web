import Link from "next/link";
import { asc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { customers, packagePriceOptions, packages, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/admin/ui";
import { NewBookingForm } from "@/components/admin/ops/new-booking-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "New booking" };

export default async function NewBookingPage(props: PageProps<"/admin/bookings/new">) {
  const user = await requirePermission("bookings:edit");
  const sp = await props.searchParams;
  const pre = Number(typeof sp.customer === "string" ? sp.customer : NaN);

  const [cust, pkgs, opts, staff] = await Promise.all([
    db
      .select({ id: customers.id, name: customers.name, email: customers.email, phone: customers.phone })
      .from(customers)
      .orderBy(asc(customers.name))
      .limit(2000),
    db
      .select({ id: packages.id, name: packages.name, kind: packages.kind, status: packages.status, pickup: packages.pickup })
      .from(packages)
      .where(ne(packages.status, "archived"))
      .orderBy(asc(packages.kind), asc(packages.sort), asc(packages.name)),
    db
      .select()
      .from(packagePriceOptions)
      .where(eq(packagePriceOptions.active, true))
      .orderBy(asc(packagePriceOptions.sort), asc(packagePriceOptions.id)),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
  ]);

  const packagesWithOptions = pkgs.map((p) => ({
    ...p,
    options: opts
      .filter((o) => o.packageId === p.id)
      .map((o) => ({
        id: o.id,
        bookingType: o.bookingType,
        label: o.label,
        priceAmount: o.priceAmount,
        currency: o.currency,
        priceBasis: o.priceBasis,
        isFromPrice: o.isFromPrice,
        minimumGuests: o.minimumGuests,
        maximumGuests: o.maximumGuests,
        validFrom: o.validFrom,
        validTo: o.validTo,
        active: o.active,
      })),
  }));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Booking management"
        title="New booking"
        description="Create a booking for a phone, WhatsApp or walk-in customer. The server calculates the estimate."
        actions={
          <Link href="/admin/bookings" className="btn btn-outline">
            Cancel
          </Link>
        }
      />
      <NewBookingForm
        customers={cust}
        packages={packagesWithOptions}
        staff={staff}
        defaultCustomerId={Number.isInteger(pre) && pre > 0 ? pre : undefined}
        currentUserId={user.id}
      />
    </div>
  );
}
