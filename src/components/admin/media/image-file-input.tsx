"use client";

import { useRef, type ComponentProps } from "react";
import { toast } from "@/components/admin/catalog/toast";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
export const IMAGE_HINT = "JPG, PNG, WebP or AVIF · large photos are made smaller automatically";
const MAX_FILES = 12;
/** The host rejects requests above about 4.5 MB in total, so all photos of one upload must fit together. */
const MAX_TOTAL_BYTES = 4_000_000;
const MAX_ORIGINAL_BYTES = 50 * 1024 * 1024;
const EDGE_STEPS = [2400, 1920, 1600, 1280, 1024];
const QUALITY_STEPS = [0.85, 0.75, 0.65];

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function shrinkImage(file: File, maxBytes: number): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error(`${file.name}: this image could not be opened. Try saving it as JPG first.`);
  try {
    for (const edge of EDGE_STEPS) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of QUALITY_STEPS) {
        let blob = await toBlob(canvas, "image/webp", quality);
        if (blob && blob.type !== "image/webp") {
          // Browser cannot write WebP: use JPEG, which has no transparency.
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          blob = await toBlob(canvas, "image/jpeg", quality);
        }
        if (blob && blob.size <= maxBytes) {
          const ext = blob.type === "image/webp" ? "webp" : "jpg";
          return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${ext}`, { type: blob.type });
        }
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error(`${file.name}: this image is too large to upload.`);
}

/** Returns the files unchanged when they fit in one upload; otherwise makes the big ones smaller. */
async function prepareImages(files: File[]): Promise<{ files: File[]; shrunk: number }> {
  if (files.length > MAX_FILES) throw new Error(`Upload at most ${MAX_FILES} images at a time.`);
  for (const f of files) {
    if (!IMAGE_ACCEPT.split(",").includes(f.type)) throw new Error(`${f.name}: only JPG, PNG, WebP or AVIF images are allowed.`);
    if (f.size > MAX_ORIGINAL_BYTES) throw new Error(`${f.name}: image must be 50 MB or smaller.`);
  }
  if (files.reduce((sum, f) => sum + f.size, 0) <= MAX_TOTAL_BYTES) return { files, shrunk: 0 };
  const share = Math.floor(MAX_TOTAL_BYTES / files.length);
  const out: File[] = [];
  let shrunk = 0;
  for (const f of files) {
    if (f.size <= share) {
      out.push(f);
    } else {
      out.push(await shrinkImage(f, share));
      shrunk++;
    }
  }
  return { files: out, shrunk };
}

/**
 * File input for photos. Large photos are resized in the browser before the form is sent.
 * The form cannot be submitted while that is running.
 */
export function ImageFileInput({
  onReady,
  ...props
}: Omit<ComponentProps<"input">, "type" | "accept" | "onChange"> & { onReady?: (input: HTMLInputElement) => void }) {
  const runRef = useRef(0);
  return (
    <input
      {...props}
      type="file"
      accept={IMAGE_ACCEPT}
      onChange={async (e) => {
        const input = e.currentTarget;
        const run = ++runRef.current;
        const picked = Array.from(input.files ?? []);
        input.setCustomValidity(picked.length ? "Please wait a moment: the photo is being prepared." : "");
        try {
          const { files, shrunk } = await prepareImages(picked);
          if (run !== runRef.current) return;
          if (shrunk) {
            const dt = new DataTransfer();
            files.forEach((f) => dt.items.add(f));
            input.files = dt.files;
            toast(shrunk === 1 ? "1 large photo was made smaller for the web." : `${shrunk} large photos were made smaller for the web.`);
          }
          input.setCustomValidity("");
          onReady?.(input);
        } catch (err) {
          if (run !== runRef.current) return;
          input.value = "";
          input.setCustomValidity("");
          toast(err instanceof Error ? err.message : "This image could not be prepared.", "error");
        }
      }}
    />
  );
}
