"use client";

import Image from "next/image";
import { startTransition, useActionState, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Images, RefreshCw, Star, Trash2 } from "lucide-react";
import {
  deletePackageImage,
  moveImage,
  replacePackageImage,
  setPrimaryImage,
  updateImageAlt,
  uploadPackageImages,
} from "@/lib/actions/catalog";
import { attachMediaToPackageAction } from "@/lib/actions/media";
import { FormMessage, SubmitButton } from "@/components/admin/forms";
import { MediaPickerModal } from "@/components/admin/media/media-picker";
import { ActionDialog, InlineActionForm, initialActionState, useResultEffect } from "./action-dialog";
import { toast } from "./toast";

export type ManagedImage = { id: number; url: string; alt: string | null; isPrimary: boolean };

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const MAX_BYTES = 6 * 1024 * 1024;

/** Client-side pre-check (the server validates again). Returns an error message or null. */
function checkFiles(files: FileList | null): string | null {
  if (!files?.length) return "Choose at least one image.";
  for (const f of Array.from(files)) {
    if (!ACCEPT.split(",").includes(f.type)) return `${f.name}: only JPG, PNG, WebP or AVIF images are allowed.`;
    if (f.size > MAX_BYTES) return `${f.name}: image must be 6 MB or smaller.`;
  }
  return null;
}

export function ImageManager({ packageId, images, canEdit }: { packageId: number | null; images: ManagedImage[]; canEdit: boolean }) {
  if (!packageId)
    return <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">Save the package (as a draft) first, then upload images.</p>;
  return (
    <div className="space-y-4">
      {images.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">No images yet.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {images.map((im, i) => (
            <ImageCard key={im.id} packageId={packageId} image={im} first={i === 0} last={i === images.length - 1} canEdit={canEdit} />
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="space-y-3">
          <UploadForm packageId={packageId} hasImages={images.length > 0} />
          <LibraryAttachButton packageId={packageId} hasImages={images.length > 0} />
        </div>
      )}
    </div>
  );
}

function LibraryAttachButton({ packageId, hasImages }: { packageId: number; hasImages: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(attachMediaToPackageAction, initialActionState);
  useResultEffect(state, (s) => {
    if (s.ok && s.message) toast(s.message);
    if (!s.ok) toast(s.error, "error");
  });

  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
      <div className="text-xs text-slate-600">
        <strong className="text-navy-900">Reuse an existing photo:</strong> Pick any uploaded image from the central Media Library along with its alt text.
      </div>
      <button type="button" disabled={pending} onClick={() => setOpen(true)} className="btn btn-outline shrink-0 text-xs">
        <Images className="h-4 w-4" /> {pending ? "Adding…" : "Add from Media Library"}
      </button>
      <MediaPickerModal
        open={open}
        onClose={() => setOpen(false)}
        defaultFolder="packages"
        title="Add image to package from Media Library"
        onSelect={(picked) => {
          const fd = new FormData();
          fd.set("packageId", String(packageId));
          fd.set("url", picked.url);
          fd.set("alt", picked.alt);
          if (!hasImages) fd.set("makePrimary", "true");
          startTransition(() => action(fd));
        }}
      />
    </div>
  );
}

function UploadForm({ packageId, hasImages }: { packageId: number; hasImages: boolean }) {
  const [state, action] = useActionState(uploadPackageImages, initialActionState);
  const [clientError, setClientError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useResultEffect(state, (s) => {
    if (s.ok) {
      if (s.message) toast(s.message);
      formRef.current?.reset();
    }
  });
  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={(e) => {
        const input = e.currentTarget.elements.namedItem("files") as HTMLInputElement;
        const msg = checkFiles(input.files);
        setClientError(msg);
        if (msg) e.preventDefault();
      }}
      className="rounded-lg border border-slate-200 bg-slate-50 p-4"
    >
      <input type="hidden" name="packageId" value={packageId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="img-files">
            Upload images
          </label>
          <input id="img-files" name="files" type="file" accept={ACCEPT} multiple className="input bg-white" onChange={(e) => setClientError(checkFiles(e.target.files))} />
          <p className="mt-1 text-xs text-slate-500">JPG, PNG, WebP or AVIF · max 6 MB each · up to 12 at once.</p>
        </div>
        <div>
          <label className="label" htmlFor="img-alt">
            Alt text (describe the photo)
          </label>
          <input id="img-alt" name="alt" maxLength={255} className="input bg-white" placeholder="e.g. Dhow sailing to Nakupenda sandbank" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" name="primary" defaultChecked={!hasImages} /> Make the first uploaded image primary
        </label>
        <SubmitButton pendingText="Uploading…">
          <ImagePlus className="h-4 w-4" /> Upload
        </SubmitButton>
      </div>
      {clientError && <p className="mt-2 text-sm text-red-600">{clientError}</p>}
      {!state.ok && (
        <div className="mt-2">
          <FormMessage state={state} />
        </div>
      )}
    </form>
  );
}

function ImageCard({
  packageId,
  image,
  first,
  last,
  canEdit,
}: {
  packageId: number;
  image: ManagedImage;
  first: boolean;
  last: boolean;
  canEdit: boolean;
}) {
  const ids = { packageId, imageId: image.id };
  const [alt, setAlt] = useState(image.alt ?? "");
  return (
    <li className={`overflow-hidden rounded-lg border bg-white ${image.isPrimary ? "border-gold-500 ring-2 ring-gold-400/40" : "border-slate-200"}`}>
      <div className="relative aspect-[4/3] bg-slate-100">
        <Image src={image.url} alt={image.alt ?? ""} fill sizes="(min-width: 1280px) 20vw, (min-width: 640px) 40vw, 90vw" className="object-cover" />
        {image.isPrimary && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-gold-500 px-2 py-0.5 text-xs font-bold text-navy-900">
            <Star className="h-3 w-3" /> Primary
          </span>
        )}
      </div>
      {canEdit && (
        <div className="space-y-2 p-3">
          <InlineActionForm action={updateImageAlt} fields={ids} className="flex gap-1">
            <input
              name="alt"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              maxLength={255}
              className="input h-8 text-xs"
              aria-label="Alt text"
              placeholder="Alt text"
            />
            <SubmitButton className="btn btn-outline h-8 px-2 text-xs" pendingText="…" disabled={alt === (image.alt ?? "")}>
              Save
            </SubmitButton>
          </InlineActionForm>
          <div className="flex flex-wrap items-center gap-1">
            <InlineActionForm action={moveImage} fields={{ ...ids, direction: "up" }}>
              <button className="btn btn-ghost h-8 w-8 p-0" disabled={first} aria-label="Move earlier" title="Move earlier">
                <ArrowLeft className="h-4 w-4" />
              </button>
            </InlineActionForm>
            <InlineActionForm action={moveImage} fields={{ ...ids, direction: "down" }}>
              <button className="btn btn-ghost h-8 w-8 p-0" disabled={last} aria-label="Move later" title="Move later">
                <ArrowRight className="h-4 w-4" />
              </button>
            </InlineActionForm>
            {!image.isPrimary && (
              <InlineActionForm action={setPrimaryImage} fields={ids}>
                <button className="btn btn-ghost h-8 px-2 text-xs" title="Set as primary image">
                  <Star className="h-4 w-4" /> Primary
                </button>
              </InlineActionForm>
            )}
            <InlineActionForm action={replacePackageImage} fields={ids}>
              <label className="btn btn-ghost h-8 cursor-pointer px-2 text-xs" title="Replace image">
                <RefreshCw className="h-4 w-4" /> Replace
                <input
                  type="file"
                  name="file"
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    const msg = checkFiles(e.target.files);
                    if (msg) {
                      toast(msg, "error");
                      e.target.value = "";
                      return;
                    }
                    e.currentTarget.form?.requestSubmit();
                  }}
                />
              </label>
            </InlineActionForm>
            <div className="ml-auto">
              <ActionDialog
                action={deletePackageImage}
                fields={ids}
                trigger={<Trash2 className="h-4 w-4 text-red-600" aria-hidden />}
                triggerLabel="Delete image"
                triggerClassName="btn btn-ghost h-8 w-8 p-0"
                title="Delete image"
                confirmLabel="Delete"
                danger
              >
                <p>Delete this image from the package?{image.isPrimary ? " The next image becomes the primary image." : ""}</p>
              </ActionDialog>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
