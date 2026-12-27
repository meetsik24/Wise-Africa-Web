"use client";

import Image from "next/image";
import { useActionState, useMemo, useRef, useState } from "react";
import { Check, Copy, ImagePlus, Search, Trash2 } from "lucide-react";
import type { MediaAsset } from "@/db/schema";
import { deleteMediaAssetAction, updateMediaAssetAction, uploadMediaAssetsAction } from "@/lib/actions/media";
import { FormMessage, SubmitButton } from "@/components/admin/forms";
import { ActionDialog, InlineActionForm, initialActionState, useResultEffect } from "@/components/admin/catalog/action-dialog";
import { toast } from "@/components/admin/catalog/toast";
import { IMAGE_ACCEPT, IMAGE_HINT, ImageFileInput } from "@/components/admin/media/image-file-input";

const MAX_BYTES = 6 * 1024 * 1024;

const FOLDERS = [
  { value: "all", label: "All images" },
  { value: "media", label: "Media Library" },
  { value: "content", label: "Blog & Pages" },
  { value: "packages", label: "Tours & Safaris" },
  { value: "services", label: "Services" },
  { value: "categories", label: "Categories" },
] as const;

function formatBytes(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function checkFiles(files: FileList | null): string | null {
  if (!files?.length) return "Choose at least one image.";
  for (const f of Array.from(files)) {
    if (!IMAGE_ACCEPT.split(",").includes(f.type)) return `${f.name}: only JPG, PNG, WebP or AVIF images are allowed.`;
    if (f.size > MAX_BYTES) return `${f.name}: image must be 6 MB or smaller.`;
  }
  return null;
}

export function MediaLibraryManager({ items }: { items: MediaAsset[] }) {
  const [uploadState, uploadAction] = useActionState(uploadMediaAssetsAction, initialActionState);
  const [clientError, setClientError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("all");
  const formRef = useRef<HTMLFormElement>(null);

  useResultEffect(uploadState, (s) => {
    if (s.ok) {
      if (s.message) toast(s.message);
      formRef.current?.reset();
    }
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (folder !== "all" && item.folder !== folder) return false;
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) ||
        (item.alt ?? "").toLowerCase().includes(q) ||
        (item.caption ?? "").toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
      );
    });
  }, [items, folder, query]);

  return (
    <div className="space-y-6">
      {/* Upload Panel */}
      <form
        ref={formRef}
        action={uploadAction}
        onSubmit={(e) => {
          const input = e.currentTarget.elements.namedItem("files") as HTMLInputElement;
          const msg = checkFiles(input.files);
          setClientError(msg);
          if (msg) e.preventDefault();
        }}
        className="card p-5"
      >
        <h2 className="font-semibold text-navy-900">Upload images to Media Library</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Uploaded images are stored in Vercel Blob and can be reused across blog posts, destination pages, tours, categories, and services.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="ml-files">Image files *</label>
            <ImageFileInput
              id="ml-files"
              name="files"
              multiple
              className="input bg-white"
              onReady={(input) => setClientError(checkFiles(input.files))}
            />
            <p className="mt-1 text-xs text-slate-500">{IMAGE_HINT} · up to 12 at once.</p>
          </div>
          <div>
            <label className="label" htmlFor="ml-alt">Default alt text (SEO)</label>
            <input
              id="ml-alt"
              name="alt"
              maxLength={255}
              placeholder="e.g. Dhow sailing at Nakupenda Sandbank, Zanzibar"
              className="input bg-white"
            />
          </div>
          <div>
            <label className="label" htmlFor="ml-folder">Folder</label>
            <select id="ml-folder" name="folder" defaultValue="media" className="input bg-white">
              <option value="media">Media Library</option>
              <option value="content">Blog &amp; Pages</option>
              <option value="packages">Tours &amp; Safaris</option>
              <option value="services">Services</option>
              <option value="categories">Categories</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-end">
          <SubmitButton pendingText="Uploading…">
            <ImagePlus className="h-4 w-4" /> Upload to library
          </SubmitButton>
        </div>
        {clientError && <p className="mt-2 text-sm text-red-600">{clientError}</p>}
        {!uploadState.ok && (
          <div className="mt-2">
            <FormMessage state={uploadState} />
          </div>
        )}
      </form>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {FOLDERS.map((f) => {
            const count = f.value === "all" ? items.length : items.filter((i) => i.folder === f.value).length;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setFolder(f.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  folder === f.value
                    ? "border-navy-900 bg-navy-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-navy-900"
                }`}
              >
                {f.label} ({count})
              </button>
            );
          })}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search filename or alt text…"
            className="input h-9 pl-9 text-sm"
          />
        </div>
      </div>

      {/* Media Grid */}
      {filtered.length === 0 ? (
        <div className="card p-10 text-center text-sm text-slate-500">
          No images match your filter. Upload new images above.
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((item) => (
            <MediaCard key={item.id} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

function MediaCard({ item }: { item: MediaAsset }) {
  const [alt, setAlt] = useState(item.alt ?? "");
  const [copied, setCopied] = useState(false);

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="relative aspect-[4/3] bg-slate-100">
        <Image src={item.url} alt={item.alt || item.filename} fill sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        <span className="absolute top-2 left-2 rounded-full bg-navy-950/80 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
          {item.folder}
        </span>
      </div>
      <div className="flex flex-1 flex-col space-y-2.5 p-3">
        <div>
          <p className="truncate text-xs font-semibold text-navy-900" title={item.filename}>
            {item.filename}
          </p>
          <p className="text-[11px] text-slate-400">
            {formatBytes(item.sizeBytes)}
            {item.sizeBytes ? " · " : ""}
            <span className="truncate">{item.url.startsWith("https://") ? "Vercel Blob" : "Local asset"}</span>
          </p>
        </div>

        <InlineActionForm action={updateMediaAssetAction} fields={{ id: item.id }} className="space-y-1.5">
          <label className="sr-only" htmlFor={`alt-${item.id}`}>
            Alt text for {item.filename}
          </label>
          <input
            id={`alt-${item.id}`}
            name="alt"
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            maxLength={255}
            placeholder="Add descriptive alt text…"
            className="input h-8 text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1 text-[11px] text-slate-500" title="Updates tours, pages, services and categories that use this photo with the old alt text. Alt text you wrote specially for one page is kept.">
              <input type="checkbox" name="syncUses" defaultChecked /> Update where used
            </label>
            <SubmitButton className="btn btn-outline h-7 px-2.5 text-xs" pendingText="…" disabled={alt === (item.alt ?? "")}>
              Save alt
            </SubmitButton>
          </div>
        </InlineActionForm>

        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(item.url);
                setCopied(true);
                toast("Image URL copied.");
                setTimeout(() => setCopied(false), 1500);
              } catch {
                toast("Could not copy URL.", "error");
              }
            }}
            className="btn btn-ghost h-7 px-2 text-xs"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy URL"}
          </button>

          <ActionDialog
            action={deleteMediaAssetAction}
            fields={{ id: item.id }}
            trigger={<Trash2 className="h-3.5 w-3.5 text-red-600" aria-hidden />}
            triggerLabel={`Delete ${item.filename}`}
            triggerClassName="btn btn-ghost h-7 w-7 p-0"
            title="Remove image from Media Library"
            confirmLabel="Remove"
            danger
          >
            <p>
              Remove <strong>{item.filename}</strong> from the Media Library? If any tour, category, service, or page still references it, the image file itself will remain intact so live pages do not break.
            </p>
          </ActionDialog>
        </div>
      </div>
    </li>
  );
}
