import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { bookings, packagePriceOptions } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatPriceOption, isOptionValid } from "@/lib/pricing";
import { PageHeader } from "@/components/admin/ui";
import { ActionForm, PendingSubmit } from "@/components/admin/ops/action-form";
import { updateBookingDetailsAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit booking" };

export default async function EditBookingPage(props: PageProps<"/admin/bookings/[id]/edit">) {
  await requirePermission("bookings:edit");
  const id = Number((await props.params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [b] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
  if (!b) notFound();
  const options = b.packageId
    ? await db
        .select()
        .from(packagePriceOptions)
        .where(
          and(
            eq(packagePriceOptions.packageId, b.packageId),
            or(eq(packagePriceOptions.active, true), b.priceOptionId ? eq(packagePriceOptions.id, b.priceOptionId) : undefined),
          ),
        )
        .orderBy(asc(packagePriceOptions.sort), asc(packagePriceOptions.id))
    : [];
  const locked = ["completed", "cancelled", "refunded"].includes(b.status);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={b.reference}
        title="Edit booking details"
        description={b.packageName}
        actions={
          <Link href={`/admin/bookings/${b.id}`} className="btn btn-outline">
            Back to booking
          </Link>
        }
      />
      {locked ? (
        <p className="card p-5 text-sm text-slate-600">Completed, cancelled or refunded bookings cannot be edited.</p>
      ) : (
        <ActionForm action={updateBookingDetailsAction} className="card grid gap-4 p-5 sm:grid-cols-2" messagePosition="top">
          <input type="hidden" name="id" value={b.id} />
          {b.packageId ? (
            <div className="sm:col-span-2">
              <label className="label" htmlFor="priceOptionId">
                Price option
              </label>
              <select id="priceOptionId" name="priceOptionId" className="input" defaultValue={b.priceOptionId ?? ""}>
                <option value="">No option (custom quotation)</option>
                {options.map((o) => {
                  const d = formatPriceOption(o);
                  return (
                    <option key={o.id} value={o.id}>
                      {d.heading}: {d.priceText}
                      {d.guestsText ? ` (${d.guestsText})` : ""}
                      {isOptionValid(o) ? "" : " — not currently valid"}
                    </option>
                  );
                })}
              </select>
              <p className="mt-1 text-xs text-slate-500">Changing the option or guests recalculates the estimate on the server.</p>
            </div>
          ) : null}
          <div>
            <label className="label" htmlFor="bookingType">
              Booking type (when no option)
            </label>
            <select id="bookingType" name="bookingType" className="input" defaultValue={b.bookingType}>
              <option value="shared">Shared</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="travelDate">
              Travel date
            </label>
            <input id="travelDate" name="travelDate" type="date" className="input" defaultValue={b.travelDate ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="adults">
              Adults
            </label>
            <input id="adults" name="adults" type="number" min={1} max={500} required className="input" defaultValue={b.adults} />
          </div>
          <div>
            <label className="label" htmlFor="children">
              Children
            </label>
            <input id="children" name="children" type="number" min={0} max={500} className="input" defaultValue={b.children} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="pickupLocation">
              Pickup location
            </label>
            <input id="pickupLocation" name="pickupLocation" maxLength={500} className="input" defaultValue={b.pickupLocation ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="specialRequests">
              Customer requests
            </label>
            <textarea id="specialRequests" name="specialRequests" rows={4} maxLength={4000} className="input" defaultValue={b.specialRequests ?? ""} />
          </div>
          <div className="sm:col-span-2">
            <PendingSubmit>Save changes</PendingSubmit>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
