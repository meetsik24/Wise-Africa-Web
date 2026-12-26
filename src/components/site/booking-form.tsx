"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { AlertCircle, Info, Loader2, Send } from "lucide-react";
import { submitBookingRequest, type BookingFormState } from "@/lib/actions/public";
import { estimateTotal, formatMoney, type PriceDisplay, type PriceOptionLike } from "@/lib/pricing";

export interface BookableOption extends PriceOptionLike {
  id: number;
  display: Pick<PriceDisplay, "heading" | "priceText" | "guestsText" | "basisText" | "priceOnRequest">;
}

export interface BookablePackage {
  slug: string;
  name: string;
  kind: "safari" | "zanzibar_tour";
  durationLabel: string | null;
  options: BookableOption[];
}

export interface BookableService {
  slug: string;
  name: string;
  priceAmount: string | null;
  currency: string;
  priceUnit: string;
  vehicleOptions: string[];
}

const initial: BookingFormState = { ok: true };

export function BookingForm({
  packages,
  services = [],
  initialSlug,
  initialServiceSlug,
  initialVehicle,
  minDate,
  depositPercent,
}: {
  packages: BookablePackage[];
  services?: BookableService[];
  initialSlug?: string;
  initialServiceSlug?: string;
  initialVehicle?: string;
  minDate: string;
  depositPercent: number;
}) {
  const [state, formAction, pending] = useActionState(submitBookingRequest, initial);
  const [selection, setSelection] = useState(() => {
    if (initialServiceSlug && services.some((s) => s.slug === initialServiceSlug)) return `service:${initialServiceSlug}`;
    if (initialSlug && packages.some((p) => p.slug === initialSlug)) return initialSlug;
    return "";
  });
  const isService = selection.startsWith("service:");
  const serviceSlug = isService ? selection.slice("service:".length) : "";
  const service = isService ? (services.find((s) => s.slug === serviceSlug) ?? null) : null;
  const pkg = !isService ? (packages.find((p) => p.slug === selection) ?? null) : null;

  const [optionId, setOptionId] = useState<number | null>(() => defaultOption(pkg));
  const [vehicleOption, setVehicleOption] = useState<string>(() => {
    if (service && initialVehicle && service.vehicleOptions.includes(initialVehicle)) return initialVehicle;
    return service?.vehicleOptions[0] ?? "";
  });
  const [adultsRaw, setAdults] = useState("2");
  const [childrenRaw, setChildren] = useState("0");
  const adults = toCount(adultsRaw, 1);
  const children = toCount(childrenRaw, 0);

  const option = pkg?.options.find((o) => o.id === optionId) ?? null;
  const guests = adults + children;
  const estimate = useMemo(() => {
    if (service) return service.priceAmount !== null ? Number(service.priceAmount) : null;
    return option ? estimateTotal(option, guests) : null;
  }, [service, option, guests]);

  const errors = !state.ok ? (state.fieldErrors ?? {}) : {};
  const err = (k: string) => errors[k]?.[0];

  const zanzibar = packages.filter((p) => p.kind === "zanzibar_tour");
  const safaris = packages.filter((p) => p.kind === "safari");

  function onSelectionChange(next: string) {
    setSelection(next);
    if (next.startsWith("service:")) {
      const nextSvc = services.find((s) => s.slug === next.slice("service:".length)) ?? null;
      setOptionId(null);
      setVehicleOption(nextSvc?.vehicleOptions[0] ?? "");
    } else {
      setOptionId(defaultOption(packages.find((p) => p.slug === next) ?? null));
      setVehicleOption("");
    }
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        // keep the typed values on validation errors (React resets forms after an action by default)
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className="space-y-8"
    >
      {!state.ok && (
        <div role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{state.error}</p>
        </div>
      )}

      {/* honeypot */}
      <div className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Leave this field empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <fieldset className="space-y-5">
        <legend className="text-lg font-bold text-navy-900">1. Your trip</legend>

        <div>
          <label htmlFor="package" className="label">
            Tour, safari or service <Req />
          </label>
          <select
            id="package"
            name="package"
            required
            className="input"
            value={selection}
            onChange={(e) => onSelectionChange(e.target.value)}
            aria-invalid={Boolean(err("package"))}
            aria-describedby={err("package") ? "package-error" : undefined}
          >
            <option value="">Choose a tour, safari or service…</option>
            {services.length > 0 && (
              <optgroup label="Services (Transfer & Car Hire)">
                {services.map((s) => (
                  <option key={s.slug} value={`service:${s.slug}`}>
                    {s.name}
                    {s.priceAmount ? ` — ${formatMoney(s.priceAmount, s.currency)} ${s.priceUnit}` : ""}
                  </option>
                ))}
              </optgroup>
            )}
            {zanzibar.length > 0 && (
              <optgroup label="Zanzibar tours">
                {zanzibar.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
            {safaris.length > 0 && (
              <optgroup label="Tanzania safaris">
                {safaris.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <FieldError id="package-error" msg={err("package")} />
          {pkg?.durationLabel && <p className="mt-1 text-xs text-slate-500">Duration: {pkg.durationLabel}</p>}
        </div>

        {service && service.vehicleOptions.length > 0 && (
          <div>
            <label htmlFor="vehicleOption" className="label">
              Vehicle option <Req />
            </label>
            <select
              id="vehicleOption"
              name="vehicleOption"
              required
              value={vehicleOption}
              onChange={(e) => setVehicleOption(e.target.value)}
              className="input"
              aria-invalid={Boolean(err("vehicleOption"))}
            >
              {service.vehicleOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <FieldError msg={err("vehicleOption")} />
          </div>
        )}

        {pkg && (
          <div role="radiogroup" aria-labelledby="booking-type-label" aria-describedby={err("priceOptionId") ? "option-error" : undefined}>
            <p id="booking-type-label" className="label">
              Booking type <Req />
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {pkg.options.map((o) => {
                const checked = o.id === optionId;
                return (
                  <label
                    key={o.id}
                    className={`relative flex cursor-pointer flex-col rounded-xl border-2 p-4 transition ${
                      checked ? "border-navy-900 bg-navy-50" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="priceOptionId"
                      value={o.id}
                      checked={checked}
                      onChange={() => setOptionId(o.id)}
                      className="sr-only"
                      required
                    />
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tracking-wide text-ocean-600 uppercase">
                        {o.bookingType === "shared" ? "Shared" : "Private"}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`h-4 w-4 rounded-full border-2 ${checked ? "border-navy-900 bg-navy-900 ring-2 ring-white ring-inset" : "border-slate-300"}`}
                      />
                    </span>
                    <span className="mt-1 font-semibold text-navy-900">{o.display.priceText}</span>
                    {o.display.guestsText && <span className="text-sm text-slate-600">{o.display.guestsText}</span>}
                    {o.display.priceOnRequest && (
                      <span className="mt-1 text-xs text-slate-500">We send you a private quotation.</span>
                    )}
                  </label>
                );
              })}
            </div>
            <FieldError id="option-error" msg={err("priceOptionId")} />
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <label htmlFor="travelDate" className="label">
              Travel date <Req />
            </label>
            <input
                id="travelDate"
                name="travelDate"
                type="date"
                required
                min={minDate}
                className="input"
                aria-invalid={Boolean(err("travelDate"))}
                aria-describedby={err("travelDate") ? "date-error" : undefined}
              />
            <FieldError id="date-error" msg={err("travelDate")} />
          </div>
          <div>
            <label htmlFor="adults" className="label">
              Adults <Req />
            </label>
            <input
              id="adults"
              name="adults"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              required
              className="input"
              value={adultsRaw}
              onChange={(e) => setAdults(e.target.value)}
              aria-invalid={Boolean(err("adults"))}
            />
            <FieldError msg={err("adults")} />
          </div>
          <div>
            <label htmlFor="children" className="label">
              Children
            </label>
            <input
              id="children"
              name="children"
              type="number"
              inputMode="numeric"
              min={0}
              max={60}
              className="input"
              value={childrenRaw}
              onChange={(e) => setChildren(e.target.value)}
            />
            <FieldError msg={err("children")} />
          </div>
        </div>

        <div>
          <label htmlFor="pickupLocation" className="label">
            Pickup location / hotel
          </label>
          <input
            id="pickupLocation"
            name="pickupLocation"
            type="text"
            maxLength={300}
            placeholder="e.g. hotel name in Stone Town, Nungwi, Paje…"
            className="input"
          />
          <FieldError msg={err("pickupLocation")} />
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="text-lg font-bold text-navy-900">2. Your details</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="name" className="label">
              Full name <Req />
            </label>
            <input id="name" name="name" type="text" autoComplete="name" required maxLength={160} className="input" aria-invalid={Boolean(err("name"))} />
            <FieldError msg={err("name")} />
          </div>
          <div>
            <label htmlFor="email" className="label">
              Email <Req />
            </label>
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={200} className="input" aria-invalid={Boolean(err("email"))} />
            <FieldError msg={err("email")} />
          </div>
          <div>
            <label htmlFor="phone" className="label">
              Phone / WhatsApp <Req />
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              maxLength={40}
              placeholder="+44 7700 900000"
              className="input"
              aria-invalid={Boolean(err("phone"))}
            />
            <FieldError msg={err("phone")} />
          </div>
          <div>
            <label htmlFor="country" className="label">
              Country
            </label>
            <input id="country" name="country" type="text" autoComplete="country-name" maxLength={80} className="input" />
          </div>
        </div>
        <div>
          <label htmlFor="specialRequests" className="label">
            Special requests
          </label>
          <textarea
            id="specialRequests"
            name="specialRequests"
            rows={4}
            maxLength={2000}
            placeholder="Children's ages, dietary needs, accommodation preferences, flights…"
            className="input"
          />
          <FieldError msg={err("specialRequests")} />
        </div>
      </fieldset>

      <div className="rounded-2xl border border-gold-500/40 bg-gold-100/60 p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-navy-800" aria-hidden="true" />
          <div className="text-sm text-navy-900">
            <p className="font-semibold">
              {service
                ? estimate !== null
                  ? `Displayed price: ${formatMoney(estimate, service.currency)} ${service.priceUnit}`
                  : "Price on Request"
                : option
                  ? estimate !== null
                    ? `Estimated total: ${formatMoney(estimate, option.currency)}`
                    : "Price on Request"
                  : "Choose a tour, safari or service to see an estimate"}
            </p>
            {service && vehicleOption && (
              <p className="mt-1 text-slate-700">Selected vehicle: {vehicleOption}.</p>
            )}
            {option && estimate !== null && (
              <p className="mt-1 text-slate-700">
                {option.priceBasis === "per_group"
                  ? "Group price."
                  : `${formatMoney(option.priceAmount, option.currency)} × ${Math.max(guests, option.minimumGuests)} guest${Math.max(guests, option.minimumGuests) === 1 ? "" : "s"}${
                      guests < option.minimumGuests ? ` (minimum ${option.minimumGuests})` : ""
                    }.`}{" "}
                This is an estimate only. Children&apos;s rates, park and marine fees are confirmed by our team.
              </p>
            )}
            <p className="mt-1 text-slate-700">
              Sending this form is a request, not a payment. WiseAfrica confirms availability and your final price, then
              sends a secure payment link ({depositPercent}% deposit).
            </p>
          </div>
        </div>
      </div>

      <button type="submit" className="btn btn-primary w-full py-3 text-base sm:w-auto sm:px-8" disabled={pending}>
        {pending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Sending request…
          </>
        ) : (
          <>
            <Send className="h-4 w-4" aria-hidden="true" /> Send booking request
          </>
        )}
      </button>
    </form>
  );
}

function defaultOption(pkg: BookablePackage | null): number | null {
  if (!pkg) return null;
  return (pkg.options.find((o) => o.bookingType === "shared") ?? pkg.options[0])?.id ?? null;
}

function toCount(v: string, min: number): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.min(60, Math.max(min, n));
}

function Req() {
  return (
    <span className="text-red-600" aria-hidden="true">
      *
    </span>
  );
}

function FieldError({ msg, id }: { msg?: string; id?: string }) {
  if (!msg) return null;
  return (
    <p id={id} className="mt-1 text-sm text-red-700">
      {msg}
    </p>
  );
}
