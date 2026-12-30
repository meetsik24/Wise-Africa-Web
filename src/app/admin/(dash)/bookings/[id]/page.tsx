import Link from "next/link";
import { notFound } from "next/navigation";
import { aliasedTable, asc, desc, eq } from "drizzle-orm";
import { AlertTriangle, CheckCircle2, Download, Mail, MessageCircle, Pencil, Phone, Printer } from "lucide-react";
import { AutoDownload } from "@/components/admin/auto-download";
import { db } from "@/db";
import { bookingEvents, bookings, customers, packagePriceOptions, packages, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDate, formatDateTime, whatsappLink } from "@/lib/format";
import { formatMoney, formatPriceOption } from "@/lib/pricing";
import { BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";
import { BookingStatusBadge } from "@/components/admin/status-badges";
import { BookingPayments } from "@/components/admin/payments/booking-payments";
import { ActionButton, ActionForm, PendingSubmit } from "@/components/admin/ops/action-form";
import { KIND_LABEL } from "@/components/admin/ops/booking-table";
import { balanceDue, hasConfirmedPrice, transitionOptions } from "@/components/admin/ops/booking-rules";
import {
  addBookingNoteAction,
  assignBookingAction,
  changeBookingStatusAction,
  confirmPriceAction,
  saveInternalNotesAction, reviewContactAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/admin/bookings/[id]">) {
  const { id } = await props.params;
  return { title: `Booking #${id}` };
}

const EVENT_LABEL: Record<string, string> = {
  created: "Created",
  status_change: "Status changed",
  note: "Note",
  payment: "Payment",
  price_confirmed: "Price confirmed",
  assigned: "Assignment",
  updated: "Details updated",
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}

export default async function BookingDetailPage(props: PageProps<"/admin/bookings/[id]">) {
  const user = await requirePermission("bookings:view");
  const { id: idParam } = await props.params;
  const justCreated = (await props.searchParams).created === "1";
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const assignee = aliasedTable(users, "assignee");
  const confirmer = aliasedTable(users, "confirmer");
  const [row] = await db
    .select({
      b: bookings,
      c: customers,
      pkg: { id: packages.id, kind: packages.kind, slug: packages.slug, status: packages.status, durationLabel: packages.durationLabel },
      opt: packagePriceOptions,
      assigneeName: assignee.name,
      confirmerName: confirmer.name,
    })
    .from(bookings)
    .innerJoin(customers, eq(customers.id, bookings.customerId))
    .leftJoin(packages, eq(packages.id, bookings.packageId))
    .leftJoin(packagePriceOptions, eq(packagePriceOptions.id, bookings.priceOptionId))
    .leftJoin(assignee, eq(assignee.id, bookings.assignedTo))
    .leftJoin(confirmer, eq(confirmer.id, bookings.priceConfirmedBy))
    .where(eq(bookings.id, id))
    .limit(1);
  if (!row) notFound();
  const { b, c, opt } = row;
  const pkg = row.pkg?.id ? row.pkg : null;

  const [events, staff] = await Promise.all([
    db
      .select({ e: bookingEvents, userName: users.name })
      .from(bookingEvents)
      .leftJoin(users, eq(users.id, bookingEvents.userId))
      .where(eq(bookingEvents.bookingId, id))
      .orderBy(desc(bookingEvents.createdAt), desc(bookingEvents.id)),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
  ]);

  const canEdit = can(user.role, "bookings:edit");
  const canConfirmPrice = can(user.role, "bookings:confirm_price");
  const canNote = canEdit || canConfirmPrice;
  const confirmed = hasConfirmedPrice(b);
  const balance = balanceDue(b);
  const transitions = transitionOptions(b).filter((t) => t.to !== "refunded" || can(user.role, "payments:refund"));
  const sent = b.submittedContact;
  const locked = ["completed", "cancelled", "refunded"].includes(b.status);
  const optDisplay = opt ? formatPriceOption(opt) : null;
  const wa = whatsappLink(c.whatsapp || c.phone, `Hello ${c.name}, this is WiseAfrica Travel & Tours about your booking ${b.reference}.`);

  return (
    <>
      <PageHeader
        eyebrow={`Booking · ${b.source === "website" ? "Website" : "Created by staff"} · ${formatDateTime(b.createdAt)}`}
        title={b.reference}
        description={b.packageName}
        actions={
          <>
            <BookingStatusBadge status={b.status} />
            <a href={`/admin/bookings/${b.id}/pdf`} download className="btn btn-gold">
              <Download className="h-4 w-4" /> Download PDF
            </a>
            <Link href={`/admin/print/bookings/${b.id}`} target="_blank" className="btn btn-outline">
              <Printer className="h-4 w-4" /> Print
            </Link>
            {canEdit && !locked && (
              <Link href={`/admin/bookings/${b.id}/edit`} className="btn btn-outline">
                <Pencil className="h-4 w-4" /> Edit details
              </Link>
            )}
          </>
        }
      />

      {justCreated && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <AutoDownload href={`/admin/bookings/${b.id}/pdf`} />
          <p className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> <strong>Booking saved.</strong> The order PDF is downloading. If it didn&apos;t start, use the
            buttons.
          </p>
          <div className="flex gap-2">
            <a href={`/admin/bookings/${b.id}/pdf`} download className="btn btn-gold">
              <Download className="h-4 w-4" /> Download PDF
            </a>
            <Link href={`/admin/print/bookings/${b.id}?auto=1`} target="_blank" className="btn btn-outline">
              <Printer className="h-4 w-4" /> Print
            </Link>
          </div>
        </div>
      )}

      {!confirmed && !["cancelled", "refunded"].includes(b.status) && (
        <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Final price not confirmed.</strong> The estimate below is indicative only and is not a quotation. Staff must confirm the
            final price (accommodation, park fees, flights, transport) before the booking can move to Awaiting Payment.
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <Panel title="Booking details">
            <dl className="divide-y divide-slate-100">
              <Row label="Package">
                {pkg ? (
                  <Link href={`/admin/packages/${pkg.id}`} className="font-medium text-navy-700 hover:underline">
                    {b.packageName}
                  </Link>
                ) : (
                  b.packageName
                )}
                {pkg && <span className="ml-2 text-xs text-slate-500">{KIND_LABEL[pkg.kind]}{pkg.durationLabel ? ` · ${pkg.durationLabel}` : ""}</span>}
              </Row>
              <Row label="Price option">
                <Badge tone={b.bookingType === "private" ? "purple" : "blue"}>{b.bookingType === "private" ? "Private" : "Shared"}</Badge>{" "}
                {optDisplay ? (
                  <span className="text-slate-600">
                    {optDisplay.heading} — {optDisplay.priceText}
                    {optDisplay.guestsText ? ` · ${optDisplay.guestsText}` : ""}
                  </span>
                ) : (
                  <span className="text-slate-500">Custom / price on request</span>
                )}
                {b.unitPrice && (
                  <div className="mt-1 text-xs text-slate-500">
                    Snapshot at booking: {formatMoney(b.unitPrice, b.currency)} {b.priceBasis === "per_group" ? "per group" : "per person"}
                  </div>
                )}
              </Row>
              <Row label="Travel date">{formatDate(b.travelDate, { weekday: "long" })}</Row>
              <Row label="Guests">
                {b.guests} ({b.adults} adult{b.adults === 1 ? "" : "s"}
                {b.children ? `, ${b.children} child${b.children === 1 ? "" : "ren"}` : ""})
              </Row>
              <Row label="Pickup">{b.pickupLocation || "—"}</Row>
              <Row label="Customer requests">
                <span className="whitespace-pre-wrap">{b.specialRequests || "—"}</span>
              </Row>
            </dl>
          </Panel>

          <Panel title="Pricing" description="Estimated total vs staff-confirmed final price (safari brief §9)">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Estimated total</div>
                <div className="mt-1 font-semibold text-slate-700">{b.estimatedTotal ? formatMoney(b.estimatedTotal, b.currency) : "On request"}</div>
              </div>
              <div className={`rounded-lg p-3 ${confirmed ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-amber-50 ring-1 ring-amber-200"}`}>
                <div className="text-xs text-slate-500">Confirmed total</div>
                <div className="mt-1 font-bold text-navy-900">{confirmed ? formatMoney(b.confirmedTotal, b.currency) : "Not confirmed"}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Amount paid</div>
                <div className="mt-1 font-semibold text-slate-700">{formatMoney(b.amountPaid, b.currency)}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Balance due</div>
                <div className={`mt-1 font-semibold ${balance ? "text-amber-700" : "text-emerald-700"}`}>
                  {balance === null ? "—" : formatMoney(balance, b.currency)}
                </div>
              </div>
            </div>
            {confirmed && b.priceConfirmedAt && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Confirmed by {row.confirmerName ?? "staff"} on {formatDateTime(b.priceConfirmedAt)}
              </p>
            )}
            {canConfirmPrice && !locked && (
              <details className="mt-4 rounded-lg border border-slate-200" open={!confirmed}>
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy-900">
                  {confirmed ? "Change confirmed final price" : "Confirm final price"}
                </summary>
                <ActionForm action={confirmPriceAction} className="grid gap-3 border-t border-slate-100 p-4 sm:grid-cols-[1fr_110px]">
                  <input type="hidden" name="id" value={b.id} />
                  <div>
                    <label className="label" htmlFor="amount">
                      Final total
                    </label>
                    <input
                      id="amount"
                      name="amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      className="input"
                      defaultValue={b.confirmedTotal ?? b.estimatedTotal ?? ""}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="currency">
                      Currency
                    </label>
                    <input id="currency" name="currency" required maxLength={3} className="input uppercase" defaultValue={b.currency} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="note">
                      What the price includes / was checked
                    </label>
                    <textarea
                      id="note"
                      name="note"
                      rows={3}
                      required
                      minLength={5}
                      className="input"
                      placeholder="e.g. Checked dates & guests; includes mid-range lodges, park & conservation fees, return flight ZNZ–ARK, 4x4 transport."
                    />
                    <p className="mt-1 text-xs text-slate-500">Consider: accommodation, park/marine fees, flights, transport, season and number of guests.</p>
                  </div>
                  <div className="sm:col-span-2">
                    <PendingSubmit pendingText="Confirming…">{confirmed ? "Update final price" : "Confirm final price"}</PendingSubmit>
                  </div>
                </ActionForm>
              </details>
            )}
          </Panel>

          <Panel title="Payments">
            <BookingPayments bookingId={b.id} />
          </Panel>

          <Panel title="Timeline">
            {canNote && (
              <ActionForm action={addBookingNoteAction} className="mb-5 space-y-2">
                <input type="hidden" name="id" value={b.id} />
                <label htmlFor="message" className="sr-only">
                  Add a note
                </label>
                <textarea id="message" name="message" rows={2} required maxLength={4000} className="input" placeholder="Add a note to the timeline…" />
                <PendingSubmit className="btn btn-outline" pendingText="Adding…">
                  Add note
                </PendingSubmit>
              </ActionForm>
            )}
            {events.length === 0 ? (
              <p className="text-sm text-slate-500">No activity yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {events.map(({ e, userName }) => (
                  <li key={e.id} className="relative">
                    <span
                      className={`absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                        e.type === "price_confirmed" ? "bg-emerald-500" : e.type === "status_change" ? "bg-navy-600" : e.type === "payment" ? "bg-ocean-500" : "bg-slate-300"
                      }`}
                    />
                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <span className="font-semibold text-slate-800">{EVENT_LABEL[e.type] ?? e.type}</span>
                      {e.type === "status_change" && e.fromStatus && e.toStatus && (
                        <span className="text-slate-600">
                          {BOOKING_STATUS_LABEL[e.fromStatus]} → {BOOKING_STATUS_LABEL[e.toStatus]}
                        </span>
                      )}
                      <span className="text-xs text-slate-400">
                        {formatDateTime(e.createdAt)} · {userName ?? "System"}
                      </span>
                    </div>
                    {e.message && <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-600">{e.message}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel title="Customer">
            <Link href={`/admin/customers/${c.id}`} className="font-semibold text-navy-700 hover:underline">
              {c.name}
            </Link>
            {c.country && <div className="text-xs text-slate-500">{c.country}</div>}
            <ul className="mt-3 space-y-2 text-sm">
              {c.email && (
                <li>
                  <a href={`mailto:${c.email}?subject=${encodeURIComponent(`Your booking ${b.reference}`)}`} className="flex items-center gap-2 text-slate-700 hover:underline">
                    <Mail className="h-4 w-4 text-slate-400" /> {c.email}
                  </a>
                </li>
              )}
              {c.phone && (
                <li>
                  <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="flex items-center gap-2 text-slate-700 hover:underline">
                    <Phone className="h-4 w-4 text-slate-400" /> {c.phone}
                  </a>
                </li>
              )}
              {wa && (
                <li>
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-whatsapp hover:underline">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                </li>
              )}
            </ul>
            {sent && (
              <div role="alert" className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p>
                  <strong>Different contact details were sent with this booking.</strong> Check with the customer on the saved number or email before you accept them.
                </p>
                <p>
                  {sent.name} · {sent.phone}
                  {sent.country ? ` · ${sent.country}` : ""}
                </p>
                {can(user.role, "customers:edit") && (
                  <div className="flex flex-wrap gap-2">
                    <ActionButton action={reviewContactAction} fields={{ id: b.id, decision: "accept" }} label="Update customer" className="btn btn-outline px-3 py-1.5 text-xs" confirm="Replace the saved name and phone number of this customer?" />
                    <ActionButton action={reviewContactAction} fields={{ id: b.id, decision: "dismiss" }} label="Dismiss" className="btn btn-ghost px-3 py-1.5 text-xs" />
                  </div>
                )}
              </div>
            )}
            {c.notes && <p className="mt-3 rounded-lg bg-slate-50 p-2 text-xs whitespace-pre-wrap text-slate-600">{c.notes}</p>}
          </Panel>

          {canEdit && (
            <Panel title="Status">
              <div className="mb-3 text-sm">
                Current: <BookingStatusBadge status={b.status} />
              </div>
              {transitions.length === 0 ? (
                <p className="text-sm text-slate-500">This is a final status.</p>
              ) : (
                <ActionForm action={changeBookingStatusAction} className="space-y-3">
                  <input type="hidden" name="id" value={b.id} />
                  <div>
                    <label className="label" htmlFor="to">
                      Move to
                    </label>
                    <select id="to" name="to" required className="input" defaultValue={transitions.find((t) => !t.blocked)?.to ?? ""}>
                      <option value="" disabled>
                        Choose…
                      </option>
                      {transitions.map((t) => (
                        <option key={t.to} value={t.to} disabled={!!t.blocked}>
                          {t.label}
                          {t.blocked ? " (blocked)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  {transitions.some((t) => t.blocked) && (
                    <ul className="space-y-1 text-xs text-amber-800">
                      {transitions
                        .filter((t) => t.blocked)
                        .map((t) => (
                          <li key={t.to}>
                            <strong>{t.label}:</strong> {t.blocked}
                          </li>
                        ))}
                    </ul>
                  )}
                  <div>
                    <label className="label" htmlFor="statusNote">
                      Note (optional)
                    </label>
                    <input id="statusNote" name="note" maxLength={2000} className="input" />
                  </div>
                  <PendingSubmit pendingText="Updating…">Update status</PendingSubmit>
                </ActionForm>
              )}
            </Panel>
          )}

          <Panel title="Assigned staff">
            {canEdit ? (
              <ActionForm action={assignBookingAction} className="flex gap-2">
                <input type="hidden" name="id" value={b.id} />
                <label htmlFor="assignedTo" className="sr-only">
                  Assigned staff
                </label>
                <select id="assignedTo" name="assignedTo" className="input" defaultValue={b.assignedTo ?? ""}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <PendingSubmit className="btn btn-outline" pendingText="…">
                  Save
                </PendingSubmit>
              </ActionForm>
            ) : (
              <p className="text-sm text-slate-700">{row.assigneeName ?? "Unassigned"}</p>
            )}
          </Panel>

          <Panel title="Internal notes" description="Staff only — never shown to the customer">
            {canEdit ? (
              <ActionForm action={saveInternalNotesAction} className="space-y-2">
                <input type="hidden" name="id" value={b.id} />
                <label htmlFor="internalNotes" className="sr-only">
                  Internal notes
                </label>
                <textarea id="internalNotes" name="internalNotes" rows={5} maxLength={8000} className="input" defaultValue={b.internalNotes ?? ""} />
                <PendingSubmit className="btn btn-outline">Save notes</PendingSubmit>
              </ActionForm>
            ) : (
              <p className="text-sm whitespace-pre-wrap text-slate-700">{b.internalNotes || "—"}</p>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
