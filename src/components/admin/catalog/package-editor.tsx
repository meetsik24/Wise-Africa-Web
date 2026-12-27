"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, type ReactNode } from "react";
import { CheckCircle2, Circle, Eye, XCircle } from "lucide-react";
import { savePackage } from "@/lib/actions/catalog";
import { FormMessage } from "@/components/admin/forms";
import { RichEditor } from "@/components/admin/rich-editor";
import type { InternalLinkTarget } from "@/lib/server/cms";
import { canPublish } from "@/lib/pricing";
import { slugify } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import { useResultEffect } from "./action-dialog";
import { ItineraryEditor, StringListEditor } from "./list-editors";
import { PriceOptionsEditor, toPriceLike } from "./price-options-editor";
import { toPayload, type EditorState } from "./editor-state";
import {
  CIRCUIT_PRESETS,
  DEPARTURE_PRESETS,
  KIND_LABEL,
  PACKAGE_STATUSES,
  STATUS_LABEL,
  durationLabelFrom,
  statusCheck,
} from "./schemas";
import { toast } from "./toast";

type Category = { id: number; name: string; kind: "safari" | "zanzibar_tour" };

export interface PackageEditorProps {
  id: number | null;
  initial: EditorState;
  /** Changes whenever the saved package changes → editor state is reset from the server. */
  version: string;
  categories: Category[];
  canPublishPerm: boolean;
  imageCount: number;
  /** Image manager (has its own forms, so it is rendered outside the package form). */
  images: ReactNode;
  publicUrl: string | null;
  linkTargets?: InternalLinkTarget[];
}

const initialSave: ActionResult<{ id: number }> = { ok: true };

export function PackageEditor(props: PackageEditorProps) {
  const [state, formAction, pending] = useActionState(savePackage, initialSave);
  useResultEffect(state as ActionResult, (s) => {
    if (s.ok && s.message) toast(s.message);
    if (!s.ok) window.scrollTo({ top: 0, behavior: "smooth" });
  });
  return <EditorBody key={props.version} {...props} state={state as ActionResult} formAction={formAction} pending={pending} />;
}

function EditorBody({
  id,
  initial,
  categories,
  canPublishPerm,
  imageCount,
  images,
  publicUrl,
  linkTargets = [],
  state,
  formAction,
  pending,
}: PackageEditorProps & { state: ActionResult; formAction: (fd: FormData) => void; pending: boolean }) {
  const [st, setSt] = useState<EditorState>(initial);
  const [slugTouched, setSlugTouched] = useState(id !== null);
  const [otherDeparture, setOtherDeparture] = useState(
    !!initial.departurePoint && !(DEPARTURE_PRESETS as readonly string[]).includes(initial.departurePoint),
  );
  const set = <K extends keyof EditorState>(k: K, v: EditorState[K]) => setSt((x) => ({ ...x, [k]: v }));

  const initialJson = useMemo(() => JSON.stringify(initial), [initial]);
  const dirty = JSON.stringify(st) !== initialJson;
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const fe = state.ok ? undefined : state.fieldErrors;
  const err = (k: string) => fe?.[k];

  const kindCategories = categories.filter((c) => c.kind === st.kind);
  const priceLikes = st.priceOptions.map(toPriceLike);
  const pubCheck = canPublish({
    name: st.name,
    destination: st.destination,
    durationLabel: st.durationLabel,
    durationDays: Number(st.durationDays) || null,
    priceOptions: priceLikes,
  });
  const selectedStatusCheck = statusCheck(st.status, {
    name: st.name,
    destination: st.destination,
    durationLabel: st.durationLabel,
    durationDays: Number(st.durationDays) || null,
    priceOptions: priceLikes,
  });
  const checklist: { label: string; ok: boolean; required: boolean }[] = [
    { label: "Name", ok: !!st.name.trim(), required: true },
    { label: "Destination / park", ok: !!st.destination.trim(), required: true },
    { label: "Duration", ok: !!st.durationLabel.trim() || Number(st.durationDays) > 0, required: true },
    { label: "At least one active, currently valid price", ok: !pubCheck.errors.some((e) => e.startsWith("At least one")), required: true },
    { label: "Guest limits and price dates are consistent", ok: !pubCheck.errors.some((e) => /guests|valid to/i.test(e)), required: true },
    { label: "Category", ok: st.categoryIds.length > 0, required: false },
    { label: "Primary image", ok: imageCount > 0, required: false },
    { label: "Short description", ok: !!st.shortDescription.trim(), required: false },
    { label: "Inclusions & exclusions", ok: st.inclusions.some((x) => x.text.trim()) && st.exclusions.some((x) => x.text.trim()), required: false },
  ];

  const payload = JSON.stringify(toPayload(st));
  const isSafari = st.kind === "safari";

  const saveButtons = (
    <div className="flex flex-col gap-2">
      {(canPublishPerm || initial.status === "draft") && (
        <button type="submit" form="package-form" name="intent" value="draft" className="btn btn-outline w-full" disabled={pending}>
          {pending ? "Saving…" : "Save as draft"}
        </button>
      )}
      <button
        type="submit"
        form="package-form"
        name="intent"
        value="save"
        className="btn btn-primary w-full"
        disabled={pending || !selectedStatusCheck.ok}
        title={!selectedStatusCheck.ok ? selectedStatusCheck.errors.join(" ") : undefined}
      >
        {pending ? "Saving…" : `Save (${STATUS_LABEL[st.status]})`}
      </button>
      {canPublishPerm && st.status !== "published" && (
        <button
          type="submit"
          form="package-form"
          name="intent"
          value="publish"
          className="btn btn-gold w-full"
          disabled={pending || !pubCheck.ok}
          title={!pubCheck.ok ? pubCheck.errors.join(" ") : undefined}
        >
          Save &amp; publish
        </button>
      )}
    </div>
  );

  return (
    <>
      <form id="package-form" action={formAction} className="hidden">
        <input type="hidden" name="payload" value={payload} />
        {id && <input type="hidden" name="id" value={id} />}
      </form>

      {!state.ok && (
        <div className="mb-4">
          <FormMessage state={state} />
        </div>
      )}

      <nav aria-label="Editor sections" className="mb-4 flex flex-wrap gap-2 text-xs">
        <a href="#package-basics" className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:border-navy-900 hover:text-navy-900">
          Basics &amp; URL slug
        </a>
        <a href="#package-prices" className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:border-navy-900 hover:text-navy-900">
          Prices
        </a>
        <a href="#package-description" className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:border-navy-900 hover:text-navy-900">
          Description
        </a>
        <a href="#package-images" className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:border-navy-900 hover:text-navy-900">
          Images &amp; alt text
        </a>
        <a href="#seo-metadata" className="rounded-full border border-navy-200 bg-navy-50 px-3 py-1 font-semibold text-navy-900 hover:bg-navy-100">
          SEO &amp; metadata ↓
        </a>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <Section id="package-basics" title="Basics" description="Fields marked * are required before the package can be published.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <span className="label">Package type *</span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Package type">
                  {(["zanzibar_tour", "safari"] as const).map((k) => (
                    <label
                      key={k}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                        st.kind === k ? "border-navy-600 bg-navy-50 font-semibold text-navy-900" : "border-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="kind-radio"
                        checked={st.kind === k}
                        onChange={() =>
                          setSt((x) => ({
                            ...x,
                            kind: k,
                            categoryIds: x.categoryIds.filter((cid) => categories.find((c) => c.id === cid)?.kind === k),
                          }))
                        }
                      />
                      {KIND_LABEL[k]}
                    </label>
                  ))}
                </div>
              </div>
              <TextField
                id="name"
                label={isSafari ? "Safari name" : "Tour name"}
                required
                value={st.name}
                error={err("name")}
                onChange={(v) => setSt((x) => ({ ...x, name: v, slug: slugTouched ? x.slug : slugify(v) }))}
                className="sm:col-span-2"
                placeholder={isSafari ? "e.g. Mikumi National Park Safari" : "e.g. Nakupenda Sandbank Tour"}
              />
              <div className="sm:col-span-2">
                <label className="label" htmlFor="slug">
                  URL slug
                </label>
                <div className="flex items-center">
                  <span className="hidden rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500 sm:block">
                    {isSafari ? "/safaris/" : "/tours/"}
                  </span>
                  <input
                    id="slug"
                    className="input sm:rounded-l-none"
                    value={st.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                    }}
                    onBlur={() => set("slug", slugify(st.slug))}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Generated from the name; must be unique. Changing the slug of an existing package automatically creates a 301 redirect from the old URL.{" "}
                  {slugTouched && (
                    <button
                      type="button"
                      className="text-navy-700 underline"
                      onClick={() => {
                        setSlugTouched(false);
                        set("slug", slugify(st.name));
                      }}
                    >
                      Regenerate from name
                    </button>
                  )}
                </p>
                {err("slug") && <p className="mt-1 text-xs text-red-600">{err("slug")!.join(", ")}</p>}
              </div>
              <TextField
                id="destination"
                label={isSafari ? "Destination / park" : "Destination / area"}
                required
                value={st.destination}
                onChange={(v) => set("destination", v)}
                error={err("destination")}
                placeholder={isSafari ? "e.g. Mikumi National Park" : "e.g. Stone Town, Zanzibar"}
              />
              <div>
                <label className="label" htmlFor="circuit">
                  Circuit
                </label>
                <input id="circuit" list="circuit-presets" className="input" value={st.circuit} onChange={(e) => set("circuit", e.target.value)} placeholder="Northern / Southern / Western" />
                <datalist id="circuit-presets">
                  {CIRCUIT_PRESETS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          </Section>

          <Section title="Duration, departure & logistics">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField id="durationDays" label="Days" inputMode="numeric" value={st.durationDays} onChange={(v) => set("durationDays", v)} error={err("durationDays")} />
              <TextField id="durationNights" label="Nights" inputMode="numeric" value={st.durationNights} onChange={(v) => set("durationNights", v)} error={err("durationNights")} />
              <div className="sm:col-span-2">
                <label className="label" htmlFor="durationLabel">
                  Duration label <span className="text-red-600">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="durationLabel"
                    className="input"
                    value={st.durationLabel}
                    onChange={(e) => set("durationLabel", e.target.value)}
                    placeholder="e.g. 2 Days / 1 Night, Half day (4–5 hours)"
                  />
                  {durationLabelFrom(Number(st.durationDays) || null, st.durationNights === "" ? null : Number(st.durationNights)) &&
                    durationLabelFrom(Number(st.durationDays) || null, st.durationNights === "" ? null : Number(st.durationNights)) !== st.durationLabel && (
                      <button
                        type="button"
                        className="btn btn-outline shrink-0 text-xs"
                        onClick={() =>
                          set("durationLabel", durationLabelFrom(Number(st.durationDays) || null, st.durationNights === "" ? null : Number(st.durationNights)))
                        }
                      >
                        Use “{durationLabelFrom(Number(st.durationDays) || null, st.durationNights === "" ? null : Number(st.durationNights))}”
                      </button>
                    )}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="departure">
                  Departure point
                </label>
                <select
                  id="departure"
                  className="input"
                  value={otherDeparture ? "__other" : st.departurePoint}
                  onChange={(e) => {
                    if (e.target.value === "__other") {
                      setOtherDeparture(true);
                    } else {
                      setOtherDeparture(false);
                      set("departurePoint", e.target.value);
                    }
                  }}
                >
                  <option value="">— Not set —</option>
                  {DEPARTURE_PRESETS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                  <option value="__other">Other…</option>
                </select>
                {otherDeparture && (
                  <input
                    className="input mt-2"
                    aria-label="Other departure point"
                    value={st.departurePoint}
                    onChange={(e) => set("departurePoint", e.target.value)}
                    placeholder="e.g. Mwanza (domestic flights quoted separately)"
                  />
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="transportIncluded">
                  Transport included in price?
                </label>
                <select id="transportIncluded" className="input" value={st.transportIncluded} onChange={(e) => set("transportIncluded", e.target.value as EditorState["transportIncluded"])}>
                  <option value="">Not specified</option>
                  <option value="yes">Yes — included</option>
                  <option value="no">No — not included / quoted separately</option>
                </select>
              </div>
              <TextArea id="transport" label="Transport / flights" value={st.transport} onChange={(v) => set("transport", v)} className="sm:col-span-2" rows={2} placeholder="e.g. 4x4 safari vehicle with pop-up roof; return flights Zanzibar–Arusha" />
              <TextArea id="accommodation" label="Accommodation" value={st.accommodation} onChange={(v) => set("accommodation", v)} className="sm:col-span-2" rows={2} placeholder="Lodge / hotel name and level (budget, mid-range, luxury)" />
              <TextArea id="pickup" label="Pickup" value={st.pickup} onChange={(v) => set("pickup", v)} className="sm:col-span-2" rows={2} placeholder="e.g. Hotel pickup in Stone Town and nearby areas" />
              <TextArea id="bestTime" label="Best time to go" value={st.bestTime} onChange={(v) => set("bestTime", v)} className="sm:col-span-2" rows={2} />
            </div>
          </Section>

          <Section id="package-prices" title="Prices" description="Shared and private prices are independent. Empty amount = Price on Request. Changing prices here only affects this package.">
            <PriceOptionsEditor options={st.priceOptions} onChange={(o) => set("priceOptions", o)} errors={fe} />
          </Section>

          <Section id="package-description" title="Description" description="Format visually with headings, lists, tables, photos, and internal links — or switch to HTML Code mode.">
            <div className="space-y-4">
              <TextArea id="shortDescription" label="Short description (cards & search results)" value={st.shortDescription} onChange={(v) => set("shortDescription", v)} rows={2} maxLength={600} error={err("shortDescription")} />
              <RichEditor
                id="description"
                label="Full description"
                value={st.description}
                onChange={(v) => set("description", v)}
                linkTargets={linkTargets}
                mediaFolder="packages"
                minHeightClass="min-h-[260px]"
              />
              {err("description") && <p className="text-xs text-red-600">{err("description")!.join(", ")}</p>}
              <StringListEditor id="highlights" label="Highlights" items={st.highlights} onChange={(v) => set("highlights", v)} addLabel="Add highlight" error={err("highlights")} />
            </div>
          </Section>

          <Section title="Itinerary">
            <ItineraryEditor items={st.itinerary} onChange={(v) => set("itinerary", v)} />
          </Section>

          <Section title="Inclusions, exclusions & what to bring">
            <div className="grid gap-6 md:grid-cols-2">
              <StringListEditor id="inclusions" label="Inclusions" hint="Services included in the price." items={st.inclusions} onChange={(v) => set("inclusions", v)} placeholder="e.g. Park entrance fees" addLabel="Add inclusion" error={err("inclusions")} />
              <StringListEditor id="exclusions" label="Exclusions" hint="Services not included in the price." items={st.exclusions} onChange={(v) => set("exclusions", v)} placeholder="e.g. Tips for the guide" addLabel="Add exclusion" error={err("exclusions")} />
              <StringListEditor id="whatToBring" label="What to bring" items={st.whatToBring} onChange={(v) => set("whatToBring", v)} placeholder="e.g. Sunscreen" addLabel="Add item" error={err("whatToBring")} />
            </div>
          </Section>

          <Section id="package-images" title="Images" description="The primary image is used on cards and as the page hero. Upload new images or pick from the Media Library.">
            {images}
          </Section>

          <Section id="seo-metadata" title="SEO & on-page metadata" description="Leave blank to use the automatic title, heading and description generated from the package details.">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="heading"
                label="Page heading (H1 override)"
                value={st.heading}
                onChange={(v) => set("heading", v)}
                error={err("heading")}
                className="sm:col-span-2"
                placeholder={st.name || "Defaults to the package name"}
              />
              <div className="sm:col-span-2">
                <TextField
                  id="metaTitle"
                  label="Meta title (search result title)"
                  value={st.metaTitle}
                  onChange={(v) => set("metaTitle", v)}
                  error={err("metaTitle")}
                  placeholder={st.name ? `${st.name} | ${isSafari ? "Tanzania Safari" : "Zanzibar Tour"}` : "Recommended: 50–60 characters"}
                />
                <p className="mt-1 text-right text-[11px] text-slate-400">{st.metaTitle.length}/160 (recommended ≤ 60)</p>
              </div>
              <TextArea
                id="metaDescription"
                label="Meta description (search snippet)"
                value={st.metaDescription}
                onChange={(v) => set("metaDescription", v)}
                rows={3}
                maxLength={320}
                error={err("metaDescription")}
                className="sm:col-span-2"
                placeholder="Recommended: 120–160 characters summarizing the experience and pricing."
              />
              <TextField
                id="ogImageUrl"
                label="Social share image URL override (optional)"
                value={st.ogImageUrl}
                onChange={(v) => set("ogImageUrl", v)}
                error={err("ogImageUrl")}
                className="sm:col-span-2"
                placeholder="Defaults to the primary package image"
              />
            </div>
          </Section>

          <Section title="Internal">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextArea
                id="confirmationNotes"
                label="Confirmation notes"
                value={st.confirmationNotes}
                onChange={(v) => set("confirmationNotes", v)}
                rows={3}
                className="sm:col-span-2"
                placeholder="What must be confirmed with suppliers before selling as all-inclusive (transport, guide, boat, entrance / marine fees…)"
              />
              <TextArea id="internalNotes" label="Internal notes (staff only)" value={st.internalNotes} onChange={(v) => set("internalNotes", v)} rows={3} className="sm:col-span-2" />
            </div>
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/60 p-4">
              <p className="text-sm font-semibold text-amber-900">Reference prices (from the brief — never shown to customers)</p>
              <p className="text-xs text-amber-800">Use these only as a guide when setting the selling prices above.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <TextField id="currentWebsitePriceUsd" label="Current website price (USD)" inputMode="decimal" value={st.currentWebsitePriceUsd} onChange={(v) => set("currentWebsitePriceUsd", v)} error={err("currentWebsitePriceUsd")} />
                <TextField id="suggestedMinUsd" label="Suggested min (USD)" inputMode="decimal" value={st.suggestedMinUsd} onChange={(v) => set("suggestedMinUsd", v)} error={err("suggestedMinUsd")} />
                <TextField id="suggestedMaxUsd" label="Suggested max (USD)" inputMode="decimal" value={st.suggestedMaxUsd} onChange={(v) => set("suggestedMaxUsd", v)} error={err("suggestedMaxUsd")} />
              </div>
            </div>
          </Section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="card p-4">
            <label className="label" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className="input"
              value={st.status}
              disabled={!canPublishPerm}
              onChange={(e) => set("status", e.target.value as EditorState["status"])}
            >
              {PACKAGE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            {!canPublishPerm && <p className="mt-1 text-xs text-slate-500">Your role cannot change the status.</p>}
            {!selectedStatusCheck.ok && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-red-700">
                {selectedStatusCheck.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            <div className="mt-4">{saveButtons}</div>
            {dirty && <p className="mt-2 text-center text-xs text-amber-700">Unsaved changes</p>}
            {id && (
              <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs">
                <Link href={`/admin/preview/${id}`} target="_blank" className="inline-flex items-center gap-1 text-navy-700 hover:underline">
                  <Eye className="h-3.5 w-3.5" /> Preview{dirty ? " (saved version)" : ""}
                </Link>
                {publicUrl && (
                  <Link href={publicUrl} target="_blank" className="text-navy-700 hover:underline">
                    View live ↗
                  </Link>
                )}
              </div>
            )}
          </div>

          <div className="card p-4">
            <h2 className="text-sm font-semibold text-navy-900">Publish checklist</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-start gap-2">
                  {c.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : c.required ? (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  ) : (
                    <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <span className={c.ok ? "text-slate-700" : c.required ? "text-red-700" : "text-slate-500"}>
                    {c.label}
                    {!c.required && <span className="text-xs text-slate-400"> (recommended)</span>}
                  </span>
                </li>
              ))}
            </ul>
            {fe?.publish && (
              <ul className="mt-2 list-disc pl-5 text-xs text-red-700">
                {fe.publish.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="card p-4">
            <h2 className="text-sm font-semibold text-navy-900">Categories</h2>
            {kindCategories.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No categories for this type yet.{" "}
                <Link href="/admin/categories" className="underline">
                  Manage categories
                </Link>
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {kindCategories.map((c) => (
                  <li key={c.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={st.categoryIds.includes(c.id)}
                        onChange={(e) =>
                          set("categoryIds", e.target.checked ? [...st.categoryIds, c.id] : st.categoryIds.filter((x) => x !== c.id))
                        }
                      />
                      {c.name}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {err("categoryIds") && <p className="mt-1 text-xs text-red-600">{err("categoryIds")!.join(", ")}</p>}
          </div>

          <div className="card space-y-3 p-4">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={st.featured} onChange={(e) => set("featured", e.target.checked)} />
              Featured on the home page
            </label>
            <TextField id="sort" label="Sort order" inputMode="numeric" value={st.sort} onChange={(v) => set("sort", v)} error={err("sort")} />
          </div>
        </aside>
      </div>

      {/* Phone / tablet sticky save bar */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
        <div className="flex gap-2">
          {(canPublishPerm || initial.status === "draft") && (
            <button type="submit" form="package-form" name="intent" value="draft" className="btn btn-outline flex-1" disabled={pending}>
              Draft
            </button>
          )}
          <button type="submit" form="package-form" name="intent" value="save" className="btn btn-primary flex-1" disabled={pending || !selectedStatusCheck.ok}>
            {pending ? "Saving…" : `Save (${STATUS_LABEL[st.status]})`}
          </button>
        </div>
      </div>
    </>
  );
}

function Section({ id, title, description, children }: { id?: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-6">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-navy-900">{title}</h2>
        {description && <p className="text-sm text-slate-500">{description}</p>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  required,
  error,
  className,
  placeholder,
  inputMode,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  error?: string[];
  className?: string;
  placeholder?: string;
  inputMode?: "numeric" | "decimal";
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>
        {label}
        {required && <span className="text-red-600"> *</span>}
      </label>
      <input id={id} className="input" value={value} placeholder={placeholder} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
      {error && <p className="mt-1 text-xs text-red-600">{error.join(", ")}</p>}
    </div>
  );
}

function TextArea({
  id,
  label,
  value,
  onChange,
  rows = 3,
  className,
  placeholder,
  maxLength,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  className?: string;
  placeholder?: string;
  maxLength?: number;
  error?: string[];
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <textarea id={id} className="input" rows={rows} value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
      {maxLength && <p className="mt-0.5 text-right text-[11px] text-slate-400">{value.length}/{maxLength}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error.join(", ")}</p>}
    </div>
  );
}
