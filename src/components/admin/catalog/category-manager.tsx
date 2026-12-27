"use client";

import Image from "next/image";
import { useState } from "react";
import { Images, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteCategory, deleteGroupDiscount, saveCategory, saveGroupDiscount } from "@/lib/actions/catalog";
import { slugify } from "@/lib/format";
import { IMAGE_HINT, ImageFileInput } from "@/components/admin/media/image-file-input";
import { MediaPickerModal } from "@/components/admin/media/media-picker";
import { ActionDialog } from "./action-dialog";
import { KIND_LABEL, type PackageKind } from "./schemas";

export type CategoryRow = {
  id: number;
  kind: PackageKind;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  heading: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  sort: number;
  packageCount: number;
};

function CategoryFields({ cat, kind }: { cat?: CategoryRow; kind: PackageKind }) {
  const [name, setName] = useState(cat?.name ?? "");
  const [slug, setSlug] = useState(cat?.slug ?? "");
  const [touched, setTouched] = useState(!!cat);
  const [imageUrl, setImageUrl] = useState(cat?.imageUrl ?? "");
  const [imageAlt, setImageAlt] = useState(cat?.imageAlt ?? "");
  const [showPicker, setShowPicker] = useState(false);
  const p = cat ? `cat-${cat.id}` : `cat-new-${kind}`;
  return (
    <div className="grid gap-3 text-slate-800 sm:grid-cols-2">
      {cat && <input type="hidden" name="id" value={cat.id} />}
      <input type="hidden" name="selectedImageUrl" value={imageUrl} />
      <div>
        <label className="label" htmlFor={`${p}-kind`}>Type</label>
        <select id={`${p}-kind`} name="kind" defaultValue={cat?.kind ?? kind} className="input">
          <option value="zanzibar_tour">{KIND_LABEL.zanzibar_tour}</option>
          <option value="safari">{KIND_LABEL.safari}</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${p}-sort`}>Sort order</label>
        <input id={`${p}-sort`} name="sort" inputMode="numeric" defaultValue={cat?.sort ?? 0} className="input" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-name`}>Name <span className="text-red-600">*</span></label>
        <input
          id={`${p}-name`}
          name="name"
          required
          maxLength={160}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!touched) setSlug(slugify(e.target.value));
          }}
          className="input"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-slug`}>Slug</label>
        <input
          id={`${p}-slug`}
          name="slug"
          value={slug}
          onChange={(e) => {
            setTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          className="input"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-desc`}>Description</label>
        <textarea id={`${p}-desc`} name="description" rows={3} maxLength={2000} defaultValue={cat?.description ?? ""} className="input" />
      </div>
      <div className="sm:col-span-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <label className="label mb-0" htmlFor={`${p}-img`}>Image</label>
          <button type="button" onClick={() => setShowPicker(true)} className="btn btn-outline h-7 px-2 text-xs">
            <Images className="h-3.5 w-3.5" /> Media Library
          </button>
        </div>
        {imageUrl && (
          <div className="mb-2 flex items-center gap-3">
            <div className="relative h-14 w-20 overflow-hidden rounded bg-slate-100">
              <Image src={imageUrl} alt={imageAlt || name || ""} fill sizes="80px" className="object-cover" />
            </div>
            <label className="inline-flex items-center gap-2 text-sm">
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
        <ImageFileInput id={`${p}-img`} name="image" className="input" />
        <p className="mt-1 text-xs text-slate-500">{IMAGE_HINT}.</p>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-alt`}>Image alt text</label>
        <input
          id={`${p}-alt`}
          name="imageAlt"
          maxLength={255}
          value={imageAlt}
          onChange={(e) => setImageAlt(e.target.value)}
          className="input"
          placeholder="Describe the category photo for SEO & accessibility"
        />
      </div>
      <MediaPickerModal
        open={showPicker}
        onClose={() => setShowPicker(false)}
        defaultFolder="categories"
        title="Choose category image from Media Library"
        onSelect={(picked) => {
          setImageUrl(picked.url);
          if (picked.alt) setImageAlt(picked.alt);
        }}
      />
      <div className="sm:col-span-2 border-t border-slate-100 pt-3">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">SEO metadata (optional)</p>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-heading`}>Page heading (H1 override)</label>
        <input id={`${p}-heading`} name="heading" maxLength={200} defaultValue={cat?.heading ?? ""} className="input" placeholder="Defaults to category name" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-mtitle`}>Meta title</label>
        <input id={`${p}-mtitle`} name="metaTitle" maxLength={160} defaultValue={cat?.metaTitle ?? ""} className="input" placeholder="Recommended: 50–60 characters" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-mdesc`}>Meta description</label>
        <textarea id={`${p}-mdesc`} name="metaDescription" rows={2} maxLength={320} defaultValue={cat?.metaDescription ?? ""} className="input" placeholder="Recommended: 120–160 characters" />
      </div>
    </div>
  );
}

export function NewCategoryButton({ kind }: { kind: PackageKind }) {
  return (
    <ActionDialog action={saveCategory} trigger={<><Plus className="h-4 w-4" /> New category</>} title={`New ${KIND_LABEL[kind].toLowerCase()} category`} confirmLabel="Create">
      <CategoryFields kind={kind} />
    </ActionDialog>
  );
}

export function CategoryActions({ cat }: { cat: CategoryRow }) {
  return (
    <div className="flex justify-end gap-0.5">
      <ActionDialog
        action={saveCategory}
        trigger={<Pencil className="h-4 w-4" aria-hidden />}
        triggerLabel={`Edit ${cat.name}`}
        triggerClassName="btn btn-ghost h-8 w-8 p-0"
        title={`Edit category — ${cat.name}`}
        confirmLabel="Save"
      >
        <CategoryFields cat={cat} kind={cat.kind} />
      </ActionDialog>
      <ActionDialog
        action={deleteCategory}
        fields={{ id: cat.id }}
        trigger={<Trash2 className="h-4 w-4 text-red-600" aria-hidden />}
        triggerLabel={`Delete ${cat.name}`}
        triggerClassName="btn btn-ghost h-8 w-8 p-0"
        title="Delete category"
        confirmLabel="Delete category"
        danger
      >
        {cat.packageCount > 0 ? (
          <>
            <p>
              “{cat.name}” is assigned to <strong>{cat.packageCount}</strong> package{cat.packageCount === 1 ? "" : "s"}. Deleting it removes the
              category from those packages; the packages themselves are kept.
            </p>
            <label className="flex items-center gap-2 font-medium text-slate-800">
              <input type="checkbox" name="detach" /> Detach from {cat.packageCount} package{cat.packageCount === 1 ? "" : "s"} and delete
            </label>
          </>
        ) : (
          <p>Delete “{cat.name}”? It is not used by any package.</p>
        )}
      </ActionDialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Group discounts
// ---------------------------------------------------------------------------

export type DiscountRow = {
  id: number;
  name: string;
  packageId: number | null;
  packageName: string | null;
  minGuests: number;
  percent: string | null;
  amountOff: string | null;
  active: boolean;
  notes: string | null;
};

function DiscountFields({ d, packages }: { d?: DiscountRow; packages: { id: number; name: string; kind: string }[] }) {
  const p = d ? `gd-${d.id}` : "gd-new";
  const type = d?.amountOff ? "amount" : "percent";
  const value = d ? String(Number(d.amountOff ?? d.percent ?? "")) : "";
  return (
    <div className="grid gap-3 text-slate-800 sm:grid-cols-2">
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-name`}>Name <span className="text-red-600">*</span></label>
        <input id={`${p}-name`} name="name" required maxLength={160} defaultValue={d?.name ?? ""} className="input" placeholder="e.g. Group of 4 or more" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-pkg`}>Applies to</label>
        <select id={`${p}-pkg`} name="packageId" defaultValue={d?.packageId ?? ""} className="input">
          <option value="">All packages</option>
          {packages.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ({x.kind === "safari" ? "safari" : "Zanzibar"})
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${p}-min`}>Minimum guests</label>
        <input id={`${p}-min`} name="minGuests" inputMode="numeric" defaultValue={d?.minGuests ?? 4} className="input" />
      </div>
      <div>
        <label className="label" htmlFor={`${p}-val`}>Discount</label>
        <div className="flex">
          <input id={`${p}-val`} name="value" inputMode="decimal" defaultValue={value} className="input rounded-r-none" />
          <select name="discountType" aria-label="Discount type" defaultValue={type} className="input -ml-px w-32 rounded-l-none">
            <option value="percent">% off</option>
            <option value="amount">USD off</option>
          </select>
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-notes`}>Notes</label>
        <textarea id={`${p}-notes`} name="notes" rows={2} maxLength={2000} defaultValue={d?.notes ?? ""} className="input" />
      </div>
      <label className="inline-flex items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={d?.active ?? true} /> Active
      </label>
    </div>
  );
}

export function NewDiscountButton({ packages }: { packages: { id: number; name: string; kind: string }[] }) {
  return (
    <ActionDialog action={saveGroupDiscount} trigger={<><Plus className="h-4 w-4" /> New discount</>} title="New group discount" confirmLabel="Create">
      <DiscountFields packages={packages} />
    </ActionDialog>
  );
}

export function DiscountActions({ d, packages }: { d: DiscountRow; packages: { id: number; name: string; kind: string }[] }) {
  return (
    <div className="flex justify-end gap-0.5">
      <ActionDialog
        action={saveGroupDiscount}
        trigger={<Pencil className="h-4 w-4" aria-hidden />}
        triggerLabel={`Edit ${d.name}`}
        triggerClassName="btn btn-ghost h-8 w-8 p-0"
        title={`Edit discount — ${d.name}`}
        confirmLabel="Save"
      >
        <DiscountFields d={d} packages={packages} />
      </ActionDialog>
      <ActionDialog
        action={deleteGroupDiscount}
        fields={{ id: d.id }}
        trigger={<Trash2 className="h-4 w-4 text-red-600" aria-hidden />}
        triggerLabel={`Delete ${d.name}`}
        triggerClassName="btn btn-ghost h-8 w-8 p-0"
        title="Delete group discount"
        confirmLabel="Delete"
        danger
      >
        <p>Delete “{d.name}”? Listed chart prices are not affected.</p>
      </ActionDialog>
    </div>
  );
}
