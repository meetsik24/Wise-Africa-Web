"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Images, Trash2 } from "lucide-react";
import type { Service } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import type { InternalLinkTarget } from "@/lib/server/cms";
import { deleteServiceAction, saveServiceAction } from "@/lib/actions/cms";
import { CONTENT_STATUSES, CONTENT_STATUS_LABEL, servicePublicPath } from "@/lib/cms";
import { slugify } from "@/lib/format";
import { FormMessage } from "@/components/admin/forms";
import { ActionDialog, clearImageInputs, submitWithoutReset, useResultEffect } from "@/components/admin/catalog/action-dialog";
import { toast } from "@/components/admin/catalog/toast";
import { RichEditor } from "@/components/admin/rich-editor";
import { IMAGE_HINT, ImageFileInput } from "@/components/admin/media/image-file-input";
import { MediaPickerModal } from "@/components/admin/media/media-picker";

const initialSave: ActionResult<{ id: number; imageUrl?: string | null }> = { ok: true };

export function ServiceEditor({
  service,
  linkTargets,
}: {
  service: Service | null;
  linkTargets: InternalLinkTarget[];
}) {
  const [state, formAction, pending] = useActionState(saveServiceAction, initialSave);
  const formRef = useRef<HTMLFormElement>(null);

  const [name, setName] = useState(service?.name ?? "");
  const [slug, setSlug] = useState(service?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(service));
  const [description, setDescription] = useState(service?.description ?? "");
  const [imageUrl, setImageUrl] = useState(service?.imageUrl ?? "");
  useResultEffect(state as ActionResult, () => {
    if (!state.ok) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (state.message) toast(state.message);
    // Follow an uploaded or removed image, so the next Save does not send the previous one back.
    if (state.data?.imageUrl !== undefined) setImageUrl(state.data.imageUrl ?? "");
    clearImageInputs(formRef.current);
  });
  const [imageAlt, setImageAlt] = useState(service?.imageAlt ?? "");
  const [showPicker, setShowPicker] = useState(false);
  const [metaTitle, setMetaTitle] = useState(service?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(service?.metaDescription ?? "");

  const fe = state.ok ? undefined : state.fieldErrors;
  const err = (k: string) => fe?.[k]?.[0];

  return (
    <div className="space-y-4">
      {!state.ok && <FormMessage state={state} />}

      <form ref={formRef} onSubmit={submitWithoutReset(formAction)} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {service && <input type="hidden" name="id" value={service.id} />}
        <input type="hidden" name="selectedImageUrl" value={imageUrl} />

        <div className="min-w-0 space-y-6">
          <section className="card">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">Service details</h2>
              <p className="text-sm text-slate-500">Shown in the website Services section and selectable in the booking form.</p>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="svc-name">
                  Service name <span className="text-red-600">*</span>
                </label>
                <input
                  id="svc-name"
                  name="name"
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slugTouched) setSlug(slugify(e.target.value));
                  }}
                  className="input"
                  placeholder="e.g. Transfer or Car Hire"
                />
                {err("name") && <p className="mt-1 text-xs text-red-600">{err("name")}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="svc-slug">URL slug</label>
                <div className="flex items-center">
                  <span className="hidden rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500 sm:block">
                    /services/
                  </span>
                  <input
                    id="svc-slug"
                    name="slug"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                    }}
                    className="input sm:rounded-l-none"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">Changing the slug of an existing service automatically creates a 301 redirect.</p>
                {err("slug") && <p className="mt-1 text-xs text-red-600">{err("slug")}</p>}
              </div>

              <div>
                <label className="label" htmlFor="svc-price">Displayed price</label>
                <div className="flex">
                  <select name="currency" aria-label="Currency" defaultValue={service?.currency ?? "USD"} className="input w-24 rounded-r-none">
                    <option value="USD">USD</option>
                    <option value="TZS">TZS</option>
                  </select>
                  <input
                    id="svc-price"
                    name="priceAmount"
                    inputMode="decimal"
                    defaultValue={service?.priceAmount ? String(Number(service.priceAmount)) : ""}
                    placeholder="e.g. 25 (blank = Price on Request)"
                    className="input -ml-px rounded-l-none"
                  />
                </div>
                {err("priceAmount") && <p className="mt-1 text-xs text-red-600">{err("priceAmount")}</p>}
              </div>

              <div>
                <label className="label" htmlFor="svc-unit">Price unit</label>
                <input
                  id="svc-unit"
                  name="priceUnit"
                  required
                  maxLength={80}
                  defaultValue={service?.priceUnit ?? "per service"}
                  placeholder="e.g. per transfer, per day"
                  className="input"
                />
                {err("priceUnit") && <p className="mt-1 text-xs text-red-600">{err("priceUnit")}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="svc-short">Short summary (cards &amp; previews)</label>
                <textarea
                  id="svc-short"
                  name="shortDescription"
                  rows={2}
                  maxLength={600}
                  defaultValue={service?.shortDescription ?? ""}
                  className="input"
                />
              </div>

              <div className="sm:col-span-2">
                <RichEditor
                  id="svc-desc"
                  name="description"
                  label="Full description"
                  value={description}
                  onChange={setDescription}
                  linkTargets={linkTargets}
                  mediaFolder="services"
                  minHeightClass="min-h-[240px]"
                />
              </div>

              <div>
                <label className="label" htmlFor="svc-vehicles">Vehicle options (one per line)</label>
                <textarea
                  id="svc-vehicles"
                  name="vehicleOptionsText"
                  rows={4}
                  defaultValue={(service?.vehicleOptions ?? []).join("\n")}
                  placeholder={"Toyota Alphard\nToyota Noah\nVolkswagen"}
                  className="input"
                />
                <p className="mt-1 text-xs text-slate-500">Shown on the service card, detail page, and selectable on /book.</p>
              </div>

              <div>
                <label className="label" htmlFor="svc-highlights">Highlights / what&apos;s included (one per line)</label>
                <textarea
                  id="svc-highlights"
                  name="highlightsText"
                  rows={4}
                  defaultValue={(service?.highlights ?? []).join("\n")}
                  placeholder={"Air-conditioned vehicle\nProfessional local driver\nFlexible pickup"}
                  className="input"
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">Image &amp; alt text</h2>
              <button type="button" onClick={() => setShowPicker(true)} className="btn btn-outline text-xs">
                <Images className="h-4 w-4" /> Choose from Media Library
              </button>
            </div>
            <div className="space-y-4 p-5">
              {imageUrl && (
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-32 overflow-hidden rounded-lg bg-slate-100">
                    <Image src={imageUrl} alt={imageAlt || name || "Service preview"} fill sizes="128px" className="object-cover" />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      name="removeImage"
                      onChange={(e) => {
                        if (e.target.checked) setImageUrl("");
                      }}
                    />{" "}
                    Remove current image
                  </label>
                </div>
              )}
              <div>
                <label className="label" htmlFor="svc-image">Or upload a new image ({IMAGE_HINT})</label>
                <ImageFileInput id="svc-image" name="image" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="svc-alt">Image alt text</label>
                <input
                  id="svc-alt"
                  name="imageAlt"
                  maxLength={255}
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Describe the image for accessibility & SEO"
                  className="input"
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">SEO &amp; on-page metadata</h2>
            </div>
            <div className="grid gap-4 p-5">
              <div>
                <label className="label" htmlFor="svc-heading">Page heading (H1 override)</label>
                <input
                  id="svc-heading"
                  name="heading"
                  maxLength={200}
                  defaultValue={service?.heading ?? ""}
                  placeholder={name || "Defaults to service name"}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="svc-mtitle">Meta title</label>
                <input
                  id="svc-mtitle"
                  name="metaTitle"
                  maxLength={160}
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  placeholder="Recommended: 50–60 characters"
                  className="input"
                />
                <p className="mt-1 text-right text-[11px] text-slate-400">{metaTitle.length}/160 (recommended ≤ 60)</p>
              </div>
              <div>
                <label className="label" htmlFor="svc-mdesc">Meta description</label>
                <textarea
                  id="svc-mdesc"
                  name="metaDescription"
                  rows={3}
                  maxLength={320}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  placeholder="Recommended: 120–160 characters"
                  className="input"
                />
                <p className="mt-1 text-right text-[11px] text-slate-400">{metaDescription.length}/320 (recommended ≤ 160)</p>
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="card space-y-4 p-4">
            <div>
              <label className="label" htmlFor="svc-status">Status</label>
              <select id="svc-status" name="status" defaultValue={service?.status ?? "published"} className="input">
                {CONTENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {CONTENT_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" name="featured" defaultChecked={service?.featured ?? true} />
              Feature on the home page
            </label>
            <div>
              <label className="label" htmlFor="svc-sort">Sort order</label>
              <input id="svc-sort" name="sort" inputMode="numeric" defaultValue={service?.sort ?? 0} className="input" />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={pending}>
              {pending ? "Saving…" : service ? "Save service" : "Create service"}
            </button>
            {service && service.status === "published" && (
              <Link href={servicePublicPath(service.slug)} target="_blank" className="block text-center text-xs text-navy-700 hover:underline">
                View live page ↗
              </Link>
            )}
          </div>
        </aside>
      </form>

      {service && (
        <div className="flex justify-end">
          <ActionDialog
            action={deleteServiceAction}
            fields={{ id: service.id, redirectTo: "/admin/services" }}
            trigger={
              <>
                <Trash2 className="h-4 w-4 text-red-600" /> Delete service
              </>
            }
            triggerClassName="btn btn-outline text-red-700"
            title={`Delete "${service.name}"`}
            confirmLabel="Delete"
            danger
          >
            <p>Delete this service? If existing bookings reference it, it will be archived instead of permanently deleted.</p>
          </ActionDialog>
        </div>
      )}

      <MediaPickerModal
        open={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={(picked) => {
          setImageUrl(picked.url);
          if (picked.alt) setImageAlt(picked.alt);
        }}
        defaultFolder="services"
        title="Choose service image from Media Library"
      />
    </div>
  );
}
