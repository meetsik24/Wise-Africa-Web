import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Mail, MessageCircle, Phone, Plus } from "lucide-react";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDateTime, whatsappLink } from "@/lib/format";
import { EmptyState, PageHeader, Panel, StatCard } from "@/components/admin/ui";
import { ActionForm, PendingSubmit } from "@/components/admin/ops/action-form";
import { BookingTable } from "@/components/admin/ops/booking-table";
import { listBookings, moneyByCurrency } from "@/components/admin/ops/queries";
import { updateCustomerAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer" };

export default async function CustomerDetailPage(props: PageProps<"/admin/customers/[id]">) {
  const user = await requirePermission("customers:view");
  const id = Number((await props.params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [c] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!c) notFound();
  const canSeeBookings = can(user.role, "bookings:view");
  const { rows } = canSeeBookings ? await listBookings({ customerId: id }) : { rows: [] };
  const canEdit = can(user.role, "customers:edit");
  const active = rows.filter((b) => !["cancelled", "refunded"].includes(b.status));
  const wa = whatsappLink(c.whatsapp || c.phone);

  return (
    <>
      <PageHeader
        eyebrow="Customer"
        title={c.name}
        description={`Customer since ${formatDateTime(c.createdAt)}`}
        actions={
          can(user.role, "bookings:edit") && (
            <Link href={`/admin/bookings/new?customer=${c.id}`} className="btn btn-primary">
              <Plus className="h-4 w-4" /> New booking
            </Link>
          )
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Bookings" value={rows.length} />
        <StatCard label="Active bookings" value={active.length} tone="green" />
        <StatCard label="Total paid" value={<span className="text-xl">{moneyByCurrency(rows.map((b) => ({ currency: b.currency, amount: b.amountPaid })))}</span>} tone="teal" />
        <StatCard
          label="Contact"
          value={
            <span className="flex gap-3 text-base">
              {c.email && (
                <a href={`mailto:${c.email}`} aria-label="Email" className="text-navy-700">
                  <Mail className="h-5 w-5" />
                </a>
              )}
              {c.phone && (
                <a href={`tel:${c.phone.replace(/\s/g, "")}`} aria-label="Call" className="text-navy-700">
                  <Phone className="h-5 w-5" />
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="text-whatsapp">
                  <MessageCircle className="h-5 w-5" />
                </a>
              )}
            </span>
          }
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Panel title="Details">
          <ActionForm action={updateCustomerAction} className="space-y-3">
            <input type="hidden" name="id" value={c.id} />
            <fieldset disabled={!canEdit} className="space-y-3">
              {(
                [
                  ["name", "Name", c.name, "text"],
                  ["email", "Email", c.email, "email"],
                  ["phone", "Phone", c.phone, "tel"],
                  ["whatsapp", "WhatsApp", c.whatsapp, "tel"],
                  ["country", "Country", c.country, "text"],
                ] as const
              ).map(([name, label, value, type]) => (
                <div key={name}>
                  <label className="label" htmlFor={name}>
                    {label}
                  </label>
                  <input id={name} name={name} type={type} className="input" defaultValue={value ?? ""} required={name === "name"} />
                </div>
              ))}
              <div>
                <label className="label" htmlFor="notes">
                  Notes (staff only)
                </label>
                <textarea id="notes" name="notes" rows={5} className="input" defaultValue={c.notes ?? ""} maxLength={8000} />
              </div>
            </fieldset>
            {canEdit && <PendingSubmit>Save customer</PendingSubmit>}
          </ActionForm>
        </Panel>
        <Panel title="Booking history">
          {!canSeeBookings ? (
            <p className="text-sm text-slate-500">You do not have access to bookings.</p>
          ) : rows.length === 0 ? (
            <EmptyState title="No bookings yet" />
          ) : (
            <div className="-m-5">
              <BookingTable rows={rows} showCustomer={false} />
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
