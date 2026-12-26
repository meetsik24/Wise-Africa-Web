"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Pencil,
  Quote,
  Trash2,
} from "lucide-react";
import type { ContentKind, ContentPage } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import type { InternalLinkTarget } from "@/lib/server/cms";
import { deleteContentPageAction, saveContentPageAction, uploadContentImageAction } from "@/lib/actions/cms";
import {
  CONTENT_KINDS,
  CONTENT_KIND_LABEL,
  CONTENT_STATUSES,
  CONTENT_STATUS_LABEL,
  CORE_SITE_PAGES,
  contentPublicPath,
} from "@/lib/cms";
import { stripMarkdown } from "@/lib/markdown";
import { slugify } from "@/lib/format";
import { FormMessage } from "@/components/admin/forms";
import { ActionDialog, useResultEffect } from "@/components/admin/catalog/action-dialog";
import { toast } from "@/components/admin/catalog/toast";
import { InternalLinkHelper } from "@/components/admin/internal-link-helper";
import { RichText } from "@/components/site/rich-text";

const initialSave: ActionResult<{ id: number }> = { ok: true };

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
  useResultEffect(state as ActionResult, (s) => {
    if (s.ok && s.message) toast(s.message);
    if (!s.ok) window.scrollTo({ top: 0, behavior: "smooth" });
  });

  const [kind, setKind] = useState<ContentKind>(page?.kind ?? defaultKind);
  const coreDefault = kind === "site_page" ? CORE_SITE_PAGES.find((c) => c.slug === (page?.slug || defaultSlug)) : null;

  const [title, setTitle] = useState(page?.title ?? coreDefault?.label ?? "");
  const [slug, setSlug] = useState(page?.slug ?? defaultSlug);
  const [slugTouched, setSlugTouched] = useState(Boolean(page || defaultSlug));
  const [body, setBody] = useState(page?.body ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [metaTitle, setMetaTitle] = useState(page?.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(page?.metaDescription ?? "");
  const [status, setStatus] = useState<ContentPage["status"]>(
    page?.status ?? (kind === "site_page" && canPublish ? "published" : "draft"),
  );
  const [showImgUpload, setShowImgUpload] = useState(false);
  const [inlineAlt, setInlineAlt] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inlineFileRef = useRef<HTMLInputElement>(null);

  const fe = state.ok ? undefined : state.fieldErrors;
  const err = (k: string) => fe?.[k]?.[0];

  const prefix = kind === "blog" ? "/blog/" : kind === "destination" ? "/destinations/" : kind === "landing" ? "/" : "";

  const words = stripMarkdown(body).split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(1, Math.round(words / 200));

  function insertAtCursor(before: string, after = "", placeholder = "") {
    const el = textareaRef.current;
    if (!el) {
      setBody((cur) => `${cur}${cur ? "\n\n" : ""}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const next = body.slice(0, start) + before + selected + after + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  async function handleInlineImageUpload() {
    const file = inlineFileRef.current?.files?.[0];
    if (!file) {
      toast("Choose an image file first.", "error");
      return;
    }
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("alt", inlineAlt.trim());
      const res = await uploadContentImageAction(fd);
      if (!res.ok) {
        toast(res.error, "error");
        return;
      }
      if (res.data) {
        insertAtCursor(`\n\n![${res.data.alt}](${res.data.url})\n\n`);
        setInlineAlt("");
        if (inlineFileRef.current) inlineFileRef.current.value = "";
        setShowImgUpload(false);
        toast("Image uploaded and inserted into content.");
      }
    } finally {
      setUploadingImg(false);
    }
  }

  return (
    <div className="space-y-4">
      {!state.ok && <FormMessage state={state} />}

      <form action={formAction} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {page && <input type="hidden" name="id" value={page.id} />}
        <div className="min-w-0 space-y-6">
          <section className="card">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">Page content</h2>
              <p className="text-sm text-slate-500">
                Create blog articles, destination hubs, custom SEO landing pages, or override headings, intro copy and metadata on core website pages.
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

              <div className="sm:col-span-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="label mb-0" htmlFor="cp-body">
                    {kind === "site_page" ? "Additional editable content section" : "Article / page body"}
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400">
                      {words} word{words === 1 ? "" : "s"} · ~{readMins} min read
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setTab("write")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${tab === "write" ? "bg-white text-navy-900 shadow-xs" : "text-slate-600"}`}
                      >
                        <Pencil className="h-3 w-3" /> Write
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab("preview")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${tab === "preview" ? "bg-white text-navy-900 shadow-xs" : "text-slate-600"}`}
                      >
                        <Eye className="h-3 w-3" /> Preview
                      </button>
                    </div>
                  </div>
                </div>

                {/* Formatting toolbar */}
                {tab === "write" && (
                  <div className="flex flex-wrap items-center gap-1 rounded-t-lg border border-b-0 border-slate-300 bg-slate-50 px-2 py-1.5">
                    <ToolBtn label="Heading 2" onClick={() => insertAtCursor("\n## ", "\n", "Section heading")}>
                      <Heading2 className="h-4 w-4" />
                    </ToolBtn>
                    <ToolBtn label="Heading 3" onClick={() => insertAtCursor("\n### ", "\n", "Subheading")}>
                      <Heading3 className="h-4 w-4" />
                    </ToolBtn>
                    <span className="mx-1 h-4 w-px bg-slate-200" />
                    <ToolBtn label="Bold" onClick={() => insertAtCursor("**", "**", "bold text")}>
                      <Bold className="h-4 w-4" />
                    </ToolBtn>
                    <ToolBtn label="Italic" onClick={() => insertAtCursor("*", "*", "italic text")}>
                      <Italic className="h-4 w-4" />
                    </ToolBtn>
                    <span className="mx-1 h-4 w-px bg-slate-200" />
                    <ToolBtn label="Bullet list" onClick={() => insertAtCursor("\n- ", "\n- Second item\n", "First item")}>
                      <List className="h-4 w-4" />
                    </ToolBtn>
                    <ToolBtn label="Numbered list" onClick={() => insertAtCursor("\n1. ", "\n2. Second step\n", "First step")}>
                      <ListOrdered className="h-4 w-4" />
                    </ToolBtn>
                    <ToolBtn label="Quote" onClick={() => insertAtCursor("\n> ", "\n", "Highlight or travel tip")}>
                      <Quote className="h-4 w-4" />
                    </ToolBtn>
                    <span className="mx-1 h-4 w-px bg-slate-200" />
                    <button
                      type="button"
                      onClick={() => setShowImgUpload((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${showImgUpload ? "bg-navy-900 text-white" : "text-slate-700 hover:bg-white"}`}
                    >
                      <ImagePlus className="h-3.5 w-3.5" /> Add photo
                    </button>
                  </div>
                )}

                {tab === "write" && showImgUpload && (
                  <div className="space-y-2 border-x border-slate-300 bg-sand-50 p-3 text-xs">
                    <p className="font-semibold text-navy-900">Upload &amp; insert inline photo</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input ref={inlineFileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="input h-8 bg-white text-xs" />
                      <input
                        type="text"
                        value={inlineAlt}
                        onChange={(e) => setInlineAlt(e.target.value)}
                        placeholder="Descriptive alt text (for SEO)"
                        maxLength={255}
                        className="input h-8 bg-white text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={handleInlineImageUpload} disabled={uploadingImg} className="btn btn-primary h-7 px-3 text-xs">
                        {uploadingImg ? "Uploading…" : "Upload & insert"}
                      </button>
                      <button type="button" onClick={() => setShowImgUpload(false)} className="btn btn-ghost h-7 px-2 text-xs">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Keep textarea mounted in form so FormData always receives body even on Preview tab */}
                <textarea
                  ref={textareaRef}
                  id="cp-body"
                  name="body"
                  rows={16}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className={
                    tab === "write"
                      ? "input rounded-t-none font-mono text-sm"
                      : "hidden"
                  }
                  placeholder={"## Why visit\n\nWrite engaging SEO copy and link to [Zanzibar Tours](/zanzibar-tours) or specific packages."}
                />

                {tab === "preview" && (
                  <div className="min-h-[340px] rounded-lg border border-slate-200 bg-white p-6">
                    {body.trim() ? (
                      <RichText content={body} className="space-y-4 leading-relaxed text-slate-700" />
                    ) : (
                      <p className="text-sm text-slate-400">Nothing written yet — switch to Write to compose your article.</p>
                    )}
                  </div>
                )}

                <InternalLinkHelper
                  targets={linkTargets}
                  onInsert={(md) => insertAtCursor(md)}
                />
              </div>
            </div>
          </section>

          <section className="card">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-navy-900">Hero image &amp; alt text</h2>
            </div>
            <div className="space-y-4 p-5">
              {page?.heroImageUrl && (
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-32 overflow-hidden rounded-lg bg-slate-100">
                    <Image src={page.heroImageUrl} alt={page.heroImageAlt || page.title} fill sizes="128px" className="object-cover" />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" name="removeImage" /> Remove current image
                  </label>
                </div>
              )}
              <div>
                <label className="label" htmlFor="cp-img">Upload hero image (JPG, PNG, WebP, AVIF · max 6 MB)</label>
                <input id="cp-img" name="heroImage" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="input" />
              </div>
              <div>
                <label className="label" htmlFor="cp-alt">Hero image alt text</label>
                <input
                  id="cp-alt"
                  name="heroImageAlt"
                  maxLength={255}
                  defaultValue={page?.heroImageAlt ?? ""}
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
    </div>
  );
}

function ToolBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="rounded p-1.5 text-slate-700 hover:bg-white hover:text-navy-900"
    >
      {children}
    </button>
  );
}
