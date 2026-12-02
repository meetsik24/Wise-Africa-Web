"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { formatPriceOption, getDisplayPrices, todayISO, toNumber, type PriceOptionLike } from "@/lib/pricing";
import { move, newKey } from "./list-editors";
import { CURRENCIES } from "./schemas";

import type { EditorOption } from "./editor-state";
export type { EditorOption };

export function toPriceLike(o: EditorOption): PriceOptionLike {
  return {
    bookingType: o.bookingType,
    label: o.label || null,
    priceAmount: o.priceAmount.trim() === "" ? null : o.priceAmount.replace(/,/g, ""),
    currency: o.currency || "USD",
    priceBasis: o.priceBasis,
    isFromPrice: o.isFromPrice,
    minimumGuests: Number(o.minimumGuests) || 1,
    maximumGuests: o.maximumGuests.trim() ? Number(o.maximumGuests) : null,
    validFrom: o.validFrom || null,
    validTo: o.validTo || null,
    active: o.active,
  };
}

export function blankOption(type: "shared" | "private"): EditorOption {
  return {
    key: newKey("opt"),
    id: null,
    bookingType: type,
    label: type === "shared" ? "Per person" : "Private tour",
    priceAmount: "",
    currency: "USD",
    priceBasis: type === "shared" ? "per_person" : "per_group",
    isFromPrice: true,
    minimumGuests: type === "shared" ? "1" : "1",
    maximumGuests: "",
    validFrom: "",
    validTo: "",
    notes: "",
    active: true,
  };
}

function visibilityNote(o: EditorOption, today: string): { text: string; tone: "ok" | "warn" } {
  const like = toPriceLike(o);
  if (!o.active) return { text: "Inactive — not shown on the website", tone: "warn" };
  if (like.validFrom && today < like.validFrom) return { text: `Not valid yet — shown from ${like.validFrom}`, tone: "warn" };
  if (like.validTo && today > like.validTo) return { text: `Expired on ${like.validTo} — not shown`, tone: "warn" };
  const n = toNumber(like.priceAmount);
  if (o.priceAmount.trim() !== "" && n === null) return { text: "Invalid amount", tone: "warn" };
  if (n === null || n <= 0) return { text: "Shown as “Price on Request” (does not count as a valid price for publishing)", tone: "warn" };
  return { text: "Valid — counts towards publishing", tone: "ok" };
}

export function PriceOptionsEditor({
  options,
  onChange,
  errors,
}: {
  options: EditorOption[];
  onChange: (o: EditorOption[]) => void;
  errors?: Record<string, string[]>;
}) {
  const today = todayISO();
  const update = (key: string, patch: Partial<EditorOption>) => onChange(options.map((o) => (o.key === key ? { ...o, ...patch } : o)));
  const display = getDisplayPrices(options.map(toPriceLike), today);
  const err = (i: number, f: string) => errors?.[`priceOptions.${i}.${f}`];

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-ocean-100 bg-ocean-100/40 p-4">
        <p className="text-xs font-semibold tracking-wide text-ocean-600 uppercase">Customer sees</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <DisplayBox title="Shared" d={display.shared} empty="No shared price — shared booking not offered" />
          <DisplayBox title="Private" d={display.private} empty="Private tour: Price on Request (fallback)" />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Shared and private are shown separately and never mixed. The lowest valid per-person price of each type is used as the headline.
        </p>
      </div>

      {options.length === 0 && (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          No price options yet. Add a shared and/or private price. A package cannot be published without at least one valid price.
        </p>
      )}

      <ol className="space-y-4">
        {options.map((o, i) => {
          const preview = formatPriceOption(toPriceLike(o));
          const note = visibilityNote(o, today);
          const p = `po-${o.key}`;
          return (
            <li key={o.key} className={`rounded-xl border p-4 ${o.active ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      o.bookingType === "shared" ? "bg-ocean-100 text-ocean-600" : "bg-navy-100 text-navy-800"
                    }`}
                  >
                    {o.bookingType === "shared" ? "Shared" : "Private"}
                  </span>
                  <span className="text-xs text-slate-500">Option {i + 1}{o.id ? ` · #${o.id}` : " · new"}</span>
                </div>
                <div className="flex items-center">
                  <button type="button" className="btn btn-ghost h-8 w-8 p-0" disabled={i === 0} onClick={() => onChange(move(options, i, i - 1))} aria-label="Move option up">
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost h-8 w-8 p-0"
                    disabled={i === options.length - 1}
                    onClick={() => onChange(move(options, i, i + 1))}
                    aria-label="Move option down"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost h-8 px-2 text-xs text-red-600"
                    onClick={() => onChange(options.filter((x) => x.key !== o.key))}
                  >
                    <Trash2 className="h-4 w-4" /> Remove
                  </button>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="label" htmlFor={`${p}-type`}>Booking type</label>
                  <select id={`${p}-type`} className="input" value={o.bookingType} onChange={(e) => update(o.key, { bookingType: e.target.value as EditorOption["bookingType"] })}>
                    <option value="shared">Shared (per person sharing)</option>
                    <option value="private">Private (exclusive vehicle / group)</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-label`}>Label</label>
                  <input id={`${p}-label`} className="input" value={o.label} maxLength={160} placeholder={o.bookingType === "shared" ? "Shared tour" : "Private tour"} onChange={(e) => update(o.key, { label: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-amount`}>Amount</label>
                  <div className="flex">
                    <select
                      aria-label="Currency"
                      className="input w-24 rounded-r-none"
                      value={o.currency}
                      onChange={(e) => update(o.key, { currency: e.target.value })}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      id={`${p}-amount`}
                      className="input -ml-px rounded-l-none"
                      inputMode="decimal"
                      placeholder="Empty = on request"
                      value={o.priceAmount}
                      onChange={(e) => update(o.key, { priceAmount: e.target.value })}
                    />
                  </div>
                  {err(i, "priceAmount") && <p className="mt-1 text-xs text-red-600">{err(i, "priceAmount")!.join(", ")}</p>}
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-basis`}>Price basis</label>
                  <select id={`${p}-basis`} className="input" value={o.priceBasis} onChange={(e) => update(o.key, { priceBasis: e.target.value as EditorOption["priceBasis"] })}>
                    <option value="per_person">Per person</option>
                    <option value="per_group">Per group (whole vehicle / group)</option>
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-min`}>Minimum guests</label>
                  <input id={`${p}-min`} className="input" inputMode="numeric" value={o.minimumGuests} onChange={(e) => update(o.key, { minimumGuests: e.target.value })} />
                  {err(i, "minimumGuests") && <p className="mt-1 text-xs text-red-600">{err(i, "minimumGuests")!.join(", ")}</p>}
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-max`}>Maximum guests</label>
                  <input id={`${p}-max`} className="input" inputMode="numeric" placeholder="Optional" value={o.maximumGuests} onChange={(e) => update(o.key, { maximumGuests: e.target.value })} />
                  {err(i, "maximumGuests") && <p className="mt-1 text-xs text-red-600">{err(i, "maximumGuests")!.join(", ")}</p>}
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-from`}>Valid from</label>
                  <input id={`${p}-from`} type="date" className="input" value={o.validFrom} onChange={(e) => update(o.key, { validFrom: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor={`${p}-to`}>Valid to</label>
                  <input id={`${p}-to`} type="date" className="input" value={o.validTo} onChange={(e) => update(o.key, { validTo: e.target.value })} />
                  {err(i, "validTo") && <p className="mt-1 text-xs text-red-600">{err(i, "validTo")!.join(", ")}</p>}
                </div>
                <div className="sm:col-span-2">
                  <label className="label" htmlFor={`${p}-notes`}>Notes (internal)</label>
                  <input id={`${p}-notes`} className="input" value={o.notes} placeholder="e.g. Low-season rate, park fees included" onChange={(e) => update(o.key, { notes: e.target.value })} />
                </div>
                <div className="flex flex-wrap items-end gap-4 sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={o.isFromPrice} onChange={(e) => update(o.key, { isFromPrice: e.target.checked })} />
                    Show as “From …” price
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={o.active} onChange={(e) => update(o.key, { active: e.target.checked })} />
                    Active
                  </label>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <div>
                  <span className="text-xs font-semibold text-ocean-600 uppercase">{preview.heading}: </span>
                  <span className="text-sm font-semibold text-navy-900">{preview.priceText}</span>
                  {preview.guestsText && <span className="text-xs text-slate-500"> · {preview.guestsText}</span>}
                  {preview.basisText && !preview.priceOnRequest && <span className="text-xs text-slate-500"> · {preview.basisText}</span>}
                </div>
                <span className={`text-xs ${note.tone === "ok" ? "text-emerald-700" : "text-amber-700"}`}>{note.text}</span>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-outline" onClick={() => onChange([...options, blankOption("shared")])}>
          <Plus className="h-4 w-4" /> Add shared price
        </button>
        <button type="button" className="btn btn-outline" onClick={() => onChange([...options, blankOption("private")])}>
          <Plus className="h-4 w-4" /> Add private price
        </button>
      </div>
    </div>
  );
}

function DisplayBox({ title, d, empty }: { title: string; d: ReturnType<typeof getDisplayPrices>["shared"]; empty: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-[11px] font-semibold text-slate-500 uppercase">{title}</div>
      {d ? (
        <>
          <div className="text-xs font-semibold text-ocean-600 uppercase">{d.heading}</div>
          <div className="font-bold text-navy-900">{d.priceText}</div>
          {d.guestsText && <div className="text-xs text-slate-500">{d.guestsText}</div>}
        </>
      ) : (
        <div className="text-sm text-slate-500">{empty}</div>
      )}
    </div>
  );
}

