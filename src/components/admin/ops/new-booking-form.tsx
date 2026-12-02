"use client";

import { useState } from "react";
import { Field, FormMessage } from "@/components/admin/forms";
import { createBookingAction } from "@/lib/actions/ops";
import { useOpsAction } from "./action-form";
import { estimateTotal, formatMoney, formatPriceOption, isOptionValid, type PriceOptionLike } from "@/lib/pricing";

export interface PackageChoice {
  id: number;
  name: string;
  kind: "safari" | "zanzibar_tour";
  status: string;
  pickup: string | null;
  options: (PriceOptionLike & { id: number })[];
}

export function NewBookingForm({
  customers,
  packages,
  staff,
  defaultCustomerId,
  currentUserId,
}: {
  customers: { id: number; name: string; email: string | null; phone: string | null }[];
  packages: PackageChoice[];
  staff: { id: number; name: string }[];
  defaultCustomerId?: number;
  currentUserId: number;
}) {
  const [state, onSubmit, pending] = useOpsAction(createBookingAction);
  const fe = state.ok ? undefined : state.fieldErrors;
  const [mode, setMode] = useState<"existing" | "new">(defaultCustomerId || customers.length ? "existing" : "new");
  const [packageId, setPackageId] = useState<number | "">("");
  const [optionId, setOptionId] = useState<number | "">("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const pkg = packages.find((p) => p.id === packageId);
  const option = pkg?.options.find((o) => o.id === optionId);
  const estimate = option ? estimateTotal(option, adults + children) : null;

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <section className="card p-5">
        <h2 className="font-semibold text-navy-900">Customer</h2>
        <div className="mt-3 flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="customerMode" value="existing" checked={mode === "existing"} onChange={() => setMode("existing")} />
            Existing customer
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="customerMode" value="new" checked={mode === "new"} onChange={() => setMode("new")} />
            New customer
          </label>
        </div>
        {mode === "existing" ? (
          <div className="mt-4">
            <Field label="Customer" name="customerId" error={fe?.customerId} required>
              <select id="customerId" name="customerId" className="input" defaultValue={defaultCustomerId ?? ""} required>
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.email ? ` — ${c.email}` : c.phone ? ` — ${c.phone}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Full name" name="name" error={fe?.name} required>
              <input id="name" name="name" className="input" required maxLength={160} />
            </Field>
            <Field label="Email" name="email" error={fe?.email} hint="Existing customers with this email are reused.">
              <input id="email" name="email" type="email" className="input" maxLength={200} />
            </Field>
            <Field label="Phone" name="phone" error={fe?.phone}>
              <input id="phone" name="phone" className="input" placeholder="+255…" maxLength={40} />
            </Field>
            <Field label="WhatsApp" name="whatsapp" error={fe?.whatsapp}>
              <input id="whatsapp" name="whatsapp" className="input" placeholder="+255…" maxLength={40} />
            </Field>
            <Field label="Country" name="country" error={fe?.country}>
              <input id="country" name="country" className="input" maxLength={80} />
            </Field>
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-navy-900">Tour / safari</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Package" name="packageId" error={fe?.packageId} required>
            <select
              id="packageId"
              name="packageId"
              className="input"
              required
              value={packageId}
              onChange={(e) => {
                setPackageId(e.target.value ? Number(e.target.value) : "");
                setOptionId("");
              }}
            >
              <option value="">Select a package…</option>
              {(["zanzibar_tour", "safari"] as const).map((k) => (
                <optgroup key={k} label={k === "safari" ? "Safaris" : "Zanzibar tours"}>
                  {packages
                    .filter((p) => p.kind === k)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.status !== "published" ? ` (${p.status})` : ""}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Price option" name="priceOptionId" error={fe?.priceOptionId} hint="Shared and private prices are separate.">
            <select
              id="priceOptionId"
              name="priceOptionId"
              className="input"
              value={optionId}
              onChange={(e) => setOptionId(e.target.value ? Number(e.target.value) : "")}
              disabled={!pkg}
            >
              <option value="">{pkg?.options.length ? "Select an option…" : "No option (custom quotation)"}</option>
              {pkg?.options.map((o) => {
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
          </Field>
          {!option && (
            <Field label="Booking type" name="bookingType">
              <select id="bookingType" name="bookingType" className="input" defaultValue="private">
                <option value="shared">Shared</option>
                <option value="private">Private</option>
              </select>
            </Field>
          )}
          <Field label="Travel date" name="travelDate" error={fe?.travelDate}>
            <input id="travelDate" name="travelDate" type="date" className="input" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Adults" name="adults" error={fe?.adults} required>
              <input
                id="adults"
                name="adults"
                type="number"
                min={1}
                max={500}
                className="input"
                value={adults}
                onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 1))}
              />
            </Field>
            <Field label="Children" name="children" error={fe?.children}>
              <input
                id="children"
                name="children"
                type="number"
                min={0}
                max={500}
                className="input"
                value={children}
                onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))}
              />
            </Field>
          </div>
          <Field label="Pickup location" name="pickupLocation" error={fe?.pickupLocation}>
            <input id="pickupLocation" name="pickupLocation" className="input" placeholder={pkg?.pickup ?? "Hotel name / area"} maxLength={500} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Customer requests" name="specialRequests" error={fe?.specialRequests}>
              <textarea id="specialRequests" name="specialRequests" rows={3} className="input" maxLength={4000} />
            </Field>
          </div>
        </div>
        <div className="mt-4 rounded-lg bg-sand-50 p-4 text-sm ring-1 ring-sand-100">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-slate-600">Estimated total (indicative)</span>
            <strong className="text-lg text-navy-900">
              {estimate !== null ? formatMoney(estimate, option?.currency) : option || pkg ? "Price on request" : "—"}
            </strong>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            The estimate is recalculated on the server. It is not a quotation — the final price must be confirmed by staff (accommodation,
            park fees, flights, transport) before the booking can move to Awaiting Payment.
          </p>
        </div>
      </section>

      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold text-navy-900 sm:col-span-2">Internal</h2>
        <Field label="Initial status" name="initialStatus">
          <select id="initialStatus" name="initialStatus" className="input" defaultValue="new_inquiry">
            <option value="new_inquiry">New Inquiry</option>
            <option value="pending_review">Pending Review</option>
            <option value="awaiting_customer_confirmation">Awaiting Customer Confirmation</option>
          </select>
        </Field>
        <Field label="Assign to" name="assignedTo" error={fe?.assignedTo}>
          <select id="assignedTo" name="assignedTo" className="input" defaultValue={currentUserId}>
            <option value="">Unassigned</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Internal notes" name="internalNotes" hint="Visible to staff only.">
            <textarea id="internalNotes" name="internalNotes" rows={3} className="input" maxLength={4000} />
          </Field>
        </div>
      </section>

      <FormMessage state={state} />
      <div className="flex justify-end gap-2">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create booking"}
        </button>
      </div>
    </form>
  );
}
