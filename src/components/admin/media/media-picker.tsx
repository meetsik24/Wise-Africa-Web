"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, Search, X } from "lucide-react";
import { ImageFileInput } from "@/components/admin/media/image-file-input";

export type MediaItem = {
  id: number;
  url: string;
  filename: string;
  alt: string | null;
  caption: string | null;
  folder: string;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
};

const FOLDERS = [
  { value: "all", label: "All folders" },
  { value: "media", label: "Media" },
  { value: "content", label: "Blog & Pages" },
  { value: "packages", label: "Tours & Safaris" },
  { value: "services", label: "Services" },
  { value: "categories", label: "Categories" },
] as const;

export function MediaPickerModal(props: {
  open: boolean;
  onClose: () => void;
  onSelect: (picked: { url: string; alt: string }) => void;
  defaultFolder?: string;
  title?: string;
}) {
  if (!props.open) return null;
  return <MediaPickerDialog {...props} />;
}

function MediaPickerDialog({
  onClose,
  onSelect,
  defaultFolder = "media",
  title = "Choose image from Media Library",
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (picked: { url: string; alt: string }) => void;
  defaultFolder?: string;
  title?: string;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("all");
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [altOverride, setAltOverride] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadAlt, setUploadAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const sp = new URLSearchParams();
    if (query.trim()) sp.set("q", query.trim());
    if (folder && folder !== "all") sp.set("folder", folder);

    fetch(`/api/admin/media?${sp.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as { items?: MediaItem[]; error?: string };
        if (!res.ok) throw new Error(data.error || "Could not load Media Library.");
        return data.items ?? [];
      })
      .then((rows) => {
        if (!cancelled) {
          setItems(rows);
          setError(null);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Could not load Media Library.");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [folder, query]);

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Choose an image file to upload.");
      return;
    }
    if (fileRef.current?.validationMessage) {
      setError(fileRef.current.validationMessage);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("alt", uploadAlt.trim());
      fd.set("folder", defaultFolder);
      const res = await fetch("/api/admin/media", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { item?: MediaItem; error?: string };
      if (!res.ok || !data.item) throw new Error(data.error || "Upload failed.");
      setItems((cur) => [data.item!, ...cur.filter((x) => x.id !== data.item!.id)]);
      setSelected(data.item);
      setAltOverride(data.item.alt ?? "");
      setUploadAlt("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={(e) => {
        // The picker sits inside the page form: Enter in a text box must not save the page.
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="font-bold text-navy-900">{title}</h2>
            <p className="text-xs text-slate-500">Select an existing image or upload a new one directly to Vercel Blob.</p>
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost h-8 w-8 p-0" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Upload bar */}
        <div className="border-b border-slate-200 bg-sand-50 px-5 py-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
            <ImageFileInput ref={fileRef} aria-label="Image file" className="input h-9 bg-white text-xs" />
            <input
              type="text"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              maxLength={255}
              placeholder="Alt text for new upload (SEO)"
              className="input h-9 bg-white text-xs"
            />
            <button type="button" onClick={handleUpload} disabled={uploading} className="btn btn-primary h-9 px-3 text-xs">
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
              {uploading ? "Uploading…" : "Upload new"}
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </div>

        {/* Search & folder filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-2.5">
          <div className="relative flex-1 min-w-48">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by filename or alt text…"
              className="input h-8 pl-8 text-xs"
            />
          </div>
          <select value={folder} onChange={(e) => setFolder(e.target.value)} className="input h-8 w-auto text-xs" aria-label="Filter folder">
            {FOLDERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading Media Library…
            </div>
          ) : items.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No images found. Upload a new image above.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {items.map((item) => {
                const isSel = selected?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(item);
                        setAltOverride(item.alt ?? "");
                      }}
                      className={`group block w-full overflow-hidden rounded-xl border text-left transition ${
                        isSel ? "border-navy-900 ring-2 ring-navy-900/20" : "border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      <div className="relative aspect-[4/3] bg-slate-100">
                        <Image
                          src={item.url}
                          alt={item.alt || item.filename}
                          fill
                          sizes="200px"
                          className="object-cover"
                        />
                        {isSel && (
                          <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <p className="truncate text-xs font-medium text-navy-900">{item.filename}</p>
                        <p className="truncate text-[11px] text-slate-500">{item.alt || "No alt text"}</p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer selection bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          {selected ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Alt text:</span>
              <input
                type="text"
                value={altOverride}
                onChange={(e) => setAltOverride(e.target.value)}
                maxLength={255}
                placeholder="Describe this image for SEO"
                className="input h-8 max-w-sm flex-1 bg-white text-xs"
              />
            </div>
          ) : (
            <p className="text-xs text-slate-500">Click an image to select it.</p>
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn btn-outline h-9 px-3 text-xs">
              Cancel
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={() => {
                if (!selected) return;
                onSelect({ url: selected.url, alt: altOverride.trim() || selected.alt || selected.filename });
                onClose();
              }}
              className="btn btn-primary h-9 px-4 text-xs"
            >
              Use selected image
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
