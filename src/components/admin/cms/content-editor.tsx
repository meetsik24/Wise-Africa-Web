"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Images, Trash2 } from "lucide-react";
import type { ContentKind, ContentPage } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import type { InternalLinkTarget } from "@/lib/server/cms";
import { deleteContentPageAction, saveContentPageAction } from "@/lib/actions/cms";
import {
  CONTENT_KINDS,
  CONTENT_KIND_LABEL,
  CONTENT_STATUSES,
  CONTENT_STATUS_LABEL,
  CORE_SITE_PAGES,
  contentPublicPath,
} from "@/lib/cms";
import { slugify } from "@/lib/format";
import { FormMessage } from "@/components/admin/forms";
import { ActionDialog, clearImageInputs, submitWithoutReset, useResultEffect } from "@/components/admin/catalog/action-dialog";
import { toast } from "@/components/admin/catalog/toast";
import { RichEditor } from "@/components/admin/rich-editor";
import { IMAGE_HINT, ImageFileInput } from "@/components/admin/media/image-file-input";
import { MediaPickerModal } from "@/components/admin/media/media-picker";

const initialSave: ActionResult<{ id: number; status?: ContentPage["status"]; imageUrl?: string | null }> = { ok: true };

export function ContentEditor({
  page,
  defaultKind = "blog",
  defaultSlug = "",
  canPublish,
  canDelete,
  linkTargets,
}: {
  page: ContentPage | null;
  defaultKind?: ContentKind;
  defaultSlug?: string;
  canPublish: boolean;
  canDelete: boolean;
  linkTargets: InternalLinkTarget[];
}) {
  const [state, formAction, pending] = useActionState(saveContentPageAction, initialSave);

  const [kind, setKind] = useState<ContentKind>(page?.kind ?? defaultKind);
  const coreDefault = kind === "site_page" ? CORE_SITE_PAGES.find((c) => c.slug === (page?.slug || defaultSlug)) : null;

  const [title, setTitle] = useState(page?.title ?? coreDefault?.label ?? "");
  const [slug, setSlug] = useState(page?.slug ?? defaultSlug);
  const [slugTouched, setSlugTouched] = useState(Boolean(page || defaultSlug));
  const [body, setBody] = useState(page?.body ?? "");
  const [heroUrl, setHeroUrl] = useState(page?.heroImageUrl ?? "");
  const [heroAlt, setHeroAlt] = useState(page?.heroImageAlt ?? "");
  const [showHeroPicker, setShowHeroPicker] = useState(false);
  const [metaTitle, setMetaTitle] = useState(page?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(page?.metaDescription ?? "");
  const [status, setStatus] = useState<ContentPage["status"]>(
    page?.status ?? (kind === "site_page" && canPublish ? "published" : "draft"),
  );
  const formRef = useRef<HTMLFormElement>(null);
  useResultEffect(state as ActionResult, () => {
    if (!state.ok) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (state.message) toast(state.message);
    // "Save & publish" / "Save as draft" change the status on the server; keep the next Save consistent with it.
    if (state.data?.status) setStatus(state.data.status);
    // Follow an uploaded or removed image, so the next Save does not send the previous one back.
    if (state.data?.imageUrl !== undefined) setHeroUrl(state.data.imageUrl ?? "");
    clearImageInputs(formRef.current);
  });

  const fe = state.ok ? undefined : state.fieldErrors;
  const err = (k: string) => fe?.[k]?.[0];

  const prefix = kind === "blog" ? "/blog/" : kind === "destination" ? "/destinations/" : kind === "landing" ? "/" : "";

  return (
    <div className="space-y-4">
      {!state.ok && <FormMessage state={state} />}

      <form ref={formRef} onSubmit={submitWithoutReset(formAction)} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {page && <input type="hidden" name="id" value={page.id} />}
        <input type="hidden" name="selectedHeroImageUrl" value={heroUrl} />

        <div className="min-w-0 space-y-6">
          <section className="card">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">Page content</h2>
              <p className="text-sm text-slate-500">
                Edit visually (headings, lists, tables, images, internal links) or switch to HTML Code mode anytime.
              </p>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="cp-kind">Content type</label>
                <select
                  id="cp-kind"
                  name="kind"
                  value={kind}
                  onChange={(e) => {
                    const next = e.target.value as ContentKind;
                    setKind(next);
                    if (next === "site_page" && !CORE_SITE_PAGES.some((c) => c.slug === slug)) {
                      setSlug(CORE_SITE_PAGES[0].slug);
                      if (!title) setTitle(CORE_SITE_PAGES[0].label);
                    }
                  }}
                  className="input"
                >
                  {CONTENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {CONTENT_KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="cp-title">
                  Title <span className="text-red-600">*</span>
                </label>
                <input
                  id="cp-title"
                  name="title"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!slugTouched && kind !== "site_page") setSlug(slugify(e.target.value));
                  }}
                  className="input"
                  placeholder={
                    kind === "blog"
                      ? "e.g. Best Time to Visit Zanzibar in 2027"
                      : kind === "destination"
                        ? "e.g. Stone Town, Zanzibar"
                        : kind === "landing"
                          ? "e.g. Zanzibar Honeymoon Packages"
                          : "e.g. Home Page"
                  }
                />
                {err("title") && <p className="mt-1 text-xs text-red-600">{err("title")}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="cp-slug">
                  {kind === "site_page" ? "Core website page" : "URL slug"}
                </label>
                {kind === "site_page" ? (
                  <select
                    id="cp-slug"
                    name="slug"
                    value={slug || CORE_SITE_PAGES[0].slug}
                    onChange={(e) => {
                      setSlug(e.target.value);
                      const matched = CORE_SITE_PAGES.find((c) => c.slug === e.target.value);
                      if (matched && !page) setTitle(matched.label);
                    }}
                    className="input"
                  >
                    {CORE_SITE_PAGES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.label} ({c.path})
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <div className="flex items-center">
                      <span className="hidden rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-500 sm:block">
                        {prefix}
                      </span>
                      <input
                        id="cp-slug"
                        name="slug"
                        value={slug}
                        onChange={(e) => {
                          setSlugTouched(true);
                          setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                        }}
                        className="input sm:rounded-l-none"
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Changing the slug of an existing page automatically creates a 301 redirect from the previous URL.
                    </p>
                  </>
                )}
                {err("slug") && <p className="mt-1 text-xs text-red-600">{err("slug")}</p>}
              </div>

              {kind === "blog" && (
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="cp-author">Author name</label>
                  <input
                    id="cp-author"
                    name="authorName"
                    maxLength={120}
                    defaultValue={page?.authorName ?? "WiseAfrica Editorial Team"}
                    className="input"
                  />
                </div>
              )}

              {kind === "destination" && (
                <div className="sm:col-span-2">
                  <label className="label" htmlFor="cp-dest">Matching tours/safaris keyword</label>
                  <input
                    id="cp-dest"
                    name="destinationMatch"
                    maxLength={160}
                    defaultValue={page?.destinationMatch ?? ""}
                    placeholder="e.g. Serengeti, Stone Town, Nungwi, Mikumi, Zanzibar"
                    className="input"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Automatically lists published tours &amp; safaris whose name, destination, or circuit matches this keyword.
                  </p>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="label" htmlFor="cp-excerpt">
                  {kind === "site_page" ? "Hero intro / subtitle override" : "Excerpt / intro summary"}
                </label>
                <textarea
                  id="cp-excerpt"
                  name="excerpt"
                  rows={3}
                  maxLength={1000}
                  defaultValue={page?.excerpt ?? ""}
                  className="input"
                  placeholder="Shown in the page hero and on listing cards."
                />
              </div>

              <div className="sm:col-span-2">
                <RichEditor
                  id="cp-body"
                  name="body"
                  label={kind === "site_page" ? "Additional editable content section" : "Article / page body"}
                  value={body}
                  onChange={setBody}
                  linkTargets={linkTargets}
                  mediaFolder="content"
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="font-semibold text-navy-900">Hero image &amp; alt text</h2>
                <p className="text-xs text-slate-500">Upload a new photo or pick an existing image from the Media Library.</p>
              </div>
              <button type="button" onClick={() => setShowHeroPicker(true)} className="btn btn-outline text-xs">
                <Images className="h-4 w-4" /> Choose from Media Library
              </button>
            </div>
            <div className="space-y-4 p-5">
              {heroUrl && (
                <div className="flex flex-wrap items-center gap-4">
                  <div className="relative h-20 w-32 overflow-hidden rounded-lg bg-slate-100">
                    <Image src={heroUrl} alt={heroAlt || title || "Hero preview"} fill sizes="128px" className="object-cover" />
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="max-w-xs truncate text-slate-500">{heroUrl}</p>
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        name="removeImage"
                        onChange={(e) => {
                          if (e.target.checked) setHeroUrl("");
                        }}
                      />{" "}
                      Remove image
                    </label>
                  </div>
                </div>
              )}
              <div>
                <label className="label" htmlFor="cp-img">Or upload a new hero image ({IMAGE_HINT})</label>
                <ImageFileInput id="cp-img" name="heroImage" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="cp-alt">Hero image alt text</label>
                <input
                  id="cp-alt"
                  name="heroImageAlt"
                  maxLength={255}
                  value={heroAlt}
                  onChange={(e) => setHeroAlt(e.target.value)}
                  placeholder="Descriptive alt text for search engines and screen readers"
                  className="input"
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">On-page SEO fields</h2>
              <p className="text-sm text-slate-500">Control the HTML title tag, meta description, H1 heading, and social preview image.</p>
            </div>
            <div className="grid gap-4 p-5">
              <div>
                <label className="label" htmlFor="cp-heading">Page heading (H1 override)</label>
                <input
                  id="cp-heading"
                  name="heading"
                  maxLength={200}
                  defaultValue={page?.heading ?? ""}
                  placeholder={title || "Defaults to page title"}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="cp-mtitle">Meta title</label>
                <input
                  id="cp-mtitle"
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
                <label className="label" htmlFor="cp-mdesc">Meta description</label>
                <textarea
                  id="cp-mdesc"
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
              <div>
                <label className="label" htmlFor="cp-og">Social share image URL override (optional)</label>
                <input
                  id="cp-og"
                  name="ogImageUrl"
                  maxLength={500}
                  defaultValue={page?.ogImageUrl ?? ""}
                  placeholder="Defaults to the hero image"
                  className="input"
                />
              </div>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="card space-y-4 p-4">
            <div>
              <label className="label" htmlFor="cp-status">Status</label>
              <select
                id="cp-status"
                name="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ContentPage["status"])}
                className="input"
              >
                {CONTENT_STATUSES.map((s) => (
                  <option key={s} value={s} disabled={s === "published" && !canPublish}>
                    {CONTENT_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              {!canPublish && <p className="mt-1 text-xs text-slate-500">Your role can save drafts only.</p>}
            </div>
            <div>
              <label className="label" htmlFor="cp-sort">Sort order</label>
              <input id="cp-sort" name="sort" inputMode="numeric" defaultValue={page?.sort ?? 0} className="input" />
            </div>
            <div className="flex flex-col gap-2">
              <button type="submit" name="intent" value="draft" className="btn btn-outline w-full" disabled={pending}>
                {pending ? "Saving…" : "Save as draft"}
              </button>
              <button type="submit" name="intent" value="save" className="btn btn-primary w-full" disabled={pending}>
                {pending ? "Saving…" : `Save (${CONTENT_STATUS_LABEL[status]})`}
              </button>
              {canPublish && status !== "published" && (
                <button type="submit" name="intent" value="publish" className="btn btn-gold w-full" disabled={pending}>
                  Save &amp; publish
                </button>
              )}
            </div>
            {page && page.status === "published" && (
              <Link href={contentPublicPath(page.kind, page.slug)} target="_blank" className="block text-center text-xs text-navy-700 hover:underline">
                View live page ↗
              </Link>
            )}
          </div>
        </aside>
      </form>

      {page && canDelete && (
        <div className="flex justify-end">
          <ActionDialog
            action={deleteContentPageAction}
            fields={{ id: page.id, redirectTo: "/admin/content" }}
            trigger={
              <>
                <Trash2 className="h-4 w-4 text-red-600" /> Delete page
              </>
            }
            triggerClassName="btn btn-outline text-red-700"
            title={`Delete "${page.title}"`}
            confirmLabel="Delete"
            danger
          >
            <p>Permanently delete &ldquo;{page.title}&rdquo;? Consider adding a redirect in SEO &amp; Redirects if it was already indexed.</p>
          </ActionDialog>
        </div>
      )}

      <MediaPickerModal
        open={showHeroPicker}
        onClose={() => setShowHeroPicker(false)}
        onSelect={(picked) => {
          setHeroUrl(picked.url);
          if (picked.alt) setHeroAlt(picked.alt);
        }}
        defaultFolder="content"
        title="Choose hero image from Media Library"
      />
    </div>
  );
}
