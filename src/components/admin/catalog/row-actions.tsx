"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Archive, Copy, DollarSign, Eye, Pencil, Trash2 } from "lucide-react";
import { formatPriceOption, type PriceOptionLike } from "@/lib/pricing";
import {
  archivePackage,
  deletePackage,
  duplicatePackage,
  setPackageStatus,
  updatePriceOption,
} from "@/lib/actions/catalog";
import { ActionDialog, initialActionState, useResultEffect } from "./action-dialog";
import { toast } from "./toast";
import { PACKAGE_STATUSES, STATUS_LABEL, type PackageStatusValue } from "./schemas";

export type RowOption = PriceOptionLike & { id: number };
export type RowPackage = { id: number; name: string; status: PackageStatusValue; bookings: number };
export type RowPerms = { edit: boolean; publish: boolean; delete: boolean };

const iconBtn = "btn btn-ghost h-8 w-8 p-0";

export function QuickStatus({ pkg, perms }: { pkg: RowPackage; perms: RowPerms }) {
  if (!perms.publish) return null;
  return <QuickStatusForm pkg={pkg} />;
}

function QuickStatusForm({ pkg }: { pkg: RowPackage }) {
  const [state, formAction] = useActionState(setPackageStatus, initialActionState);
  // Bumped after a rejected change so the select falls back to the saved status.
  const [resetKey, setResetKey] = useState(0);
  useResultEffect(state, (s) => {
    if (!s.ok) {
      toast(s.error, "error");
      setResetKey((k) => k + 1);
    } else if (s.message) toast(s.message);
  });
  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={pkg.id} />
      <label className="sr-only" htmlFor={`status-${pkg.id}`}>
        Status of {pkg.name}
      </label>
      <select
        id={`status-${pkg.id}`}
        name="status"
        defaultValue={pkg.status}
        key={`${pkg.status}-${resetKey}`}
        className="input h-8 w-auto py-0 pr-8 text-xs"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
      >
        {PACKAGE_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>
    </form>
  );
}

function PriceFields({ options }: { options: RowOption[] }) {
  const [optionId, setOptionId] = useState(options[0]?.id ?? 0);
  const current = options.find((o) => o.id === optionId) ?? options[0];
  const [amount, setAmount] = useState(current?.priceAmount == null ? "" : String(Number(current.priceAmount)));
  if (!current) return <p>This package has no price options yet. Open the editor to add shared / private prices.</p>;
  const preview = formatPriceOption({ ...current, priceAmount: amount.trim() === "" ? null : amount });
  return (
    <>
      <input type="hidden" name="optionId" value={current.id} />
      <div>
        <label className="label" htmlFor="qp-option">
          Price option
        </label>
        <select
          id="qp-option"
          className="input"
          value={current.id}
          onChange={(e) => {
            const o = options.find((x) => x.id === Number(e.target.value))!;
            setOptionId(o.id);
            setAmount(o.priceAmount == null ? "" : String(Number(o.priceAmount)));
          }}
        >
          {options.map((o) => {
            const d = formatPriceOption(o);
            return (
              <option key={o.id} value={o.id}>
                {o.bookingType === "shared" ? "Shared" : "Private"} · {o.label || d.heading} — {d.priceText}
                {o.active === false ? " (inactive)" : ""}
              </option>
            );
          })}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="qp-amount">
          New amount ({current.currency}, {current.priceBasis === "per_group" ? "per group" : "per person"})
        </label>
        <input
          id="qp-amount"
          name="priceAmount"
          inputMode="decimal"
          className="input"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Empty = Price on Request"
        />
        <p className="mt-1 text-xs text-slate-500">Leave empty for “Price on Request”. Only this option of this package changes.</p>
      </div>
      <div className="rounded-lg bg-slate-50 p-3">
        <div className="text-xs font-semibold text-ocean-600 uppercase">{preview.heading}</div>
        <div className="font-semibold text-navy-900">{preview.priceText}</div>
        {preview.guestsText && <div className="text-xs text-slate-500">{preview.guestsText}</div>}
      </div>
    </>
  );
}

export function PackageRowActions({
  pkg,
  options,
  perms,
  onEditPage,
}: {
  pkg: RowPackage;
  options: RowOption[];
  perms: RowPerms;
  /** Rendered on the package's own edit page: hide "Edit" and return to the list after a delete. */
  onEditPage?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-0.5">
      {perms.edit && !onEditPage && (
        <Link href={`/admin/packages/${pkg.id}`} className="btn btn-outline h-8 px-2.5 text-xs" title="Edit content & SEO" aria-label={`Edit ${pkg.name}`}>
          <Pencil className="h-3.5 w-3.5" /> Edit
        </Link>
      )}
      <Link href={`/admin/preview/${pkg.id}`} target="_blank" className={iconBtn} title="Preview" aria-label={`Preview ${pkg.name}`}>
        <Eye className="h-4 w-4" />
      </Link>
      {perms.edit && (
        <ActionDialog
          action={updatePriceOption}
          fields={{ packageId: pkg.id }}
          trigger={<DollarSign className="h-4 w-4" aria-hidden />}
          triggerLabel={`Change price of ${pkg.name}`}
          triggerClassName={iconBtn}
          title={`Change price — ${pkg.name}`}
          confirmLabel="Save price"
        >
          <PriceFields options={options} />
        </ActionDialog>
      )}
      {perms.edit && (
        <ActionDialog
          action={duplicatePackage}
          fields={{ id: pkg.id }}
          trigger={<Copy className="h-4 w-4" aria-hidden />}
          triggerLabel={`Duplicate ${pkg.name}`}
          triggerClassName={iconBtn}
          title="Duplicate package"
          confirmLabel="Duplicate"
        >
          <p>
            Create a <strong>Draft</strong> copy of “{pkg.name}” with all prices, inclusions, images and categories? The
            copy is not visible on the website until you publish it.
          </p>
        </ActionDialog>
      )}
      {perms.publish && pkg.status !== "archived" && (
        <ActionDialog
          action={archivePackage}
          fields={{ id: pkg.id }}
          trigger={<Archive className="h-4 w-4" aria-hidden />}
          triggerLabel={`Archive ${pkg.name}`}
          triggerClassName={iconBtn}
          title="Archive package"
          confirmLabel="Archive"
        >
          <p>“{pkg.name}” will be hidden from the website but kept with its booking history. You can restore it later by changing the status.</p>
        </ActionDialog>
      )}
      {perms.delete && (
        <ActionDialog
          action={deletePackage}
          fields={onEditPage ? { id: pkg.id, redirectTo: "/admin/packages" } : { id: pkg.id }}
          trigger={<Trash2 className="h-4 w-4 text-red-600" aria-hidden />}
          triggerLabel={`Delete ${pkg.name}`}
          triggerClassName={iconBtn}
          title="Delete package"
          confirmLabel={pkg.bookings > 0 ? "Archive instead" : "Delete permanently"}
          danger
        >
          {pkg.bookings > 0 ? (
            <p>
              “{pkg.name}” is referenced by <strong>{pkg.bookings}</strong> booking{pkg.bookings === 1 ? "" : "s"}, so it
              cannot be deleted. It will be <strong>archived</strong> instead (hidden from the website, history kept).
            </p>
          ) : (
            <p>
              Permanently delete “{pkg.name}” with its prices, inclusions and images? This cannot be undone. Consider
              <strong> Archive</strong> if you may need it again.
            </p>
          )}
        </ActionDialog>
      )}
    </div>
  );
}
