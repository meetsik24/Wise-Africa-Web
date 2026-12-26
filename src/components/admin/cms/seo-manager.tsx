"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import type { RedirectRule } from "@/db/schema";
import { deleteRedirectAction, saveRedirectAction } from "@/lib/actions/cms";
import { ActionDialog } from "@/components/admin/catalog/action-dialog";

function RedirectFields({ rule }: { rule?: RedirectRule }) {
  const p = rule ? `redir-${rule.id}` : "redir-new";
  return (
    <div className="grid gap-3 text-slate-800 sm:grid-cols-2">
      {rule && <input type="hidden" name="id" value={rule.id} />}
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-from`}>
          Old URL path <span className="text-red-600">*</span>
        </label>
        <input
          id={`${p}-from`}
          name="fromPath"
          required
          maxLength={300}
          defaultValue={rule?.fromPath ?? ""}
          placeholder="/tours/old-tour-slug"
          className="input font-mono text-sm"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-to`}>
          New destination path or URL <span className="text-red-600">*</span>
        </label>
        <input
          id={`${p}-to`}
          name="toPath"
          required
          maxLength={300}
          defaultValue={rule?.toPath ?? ""}
          placeholder="/tours/new-tour-slug"
          className="input font-mono text-sm"
        />
      </div>
      <div>
        <label className="label" htmlFor={`${p}-code`}>Redirect type</label>
        <select id={`${p}-code`} name="statusCode" defaultValue={rule?.statusCode ?? 301} className="input">
          <option value={301}>301 — Permanent (SEO default)</option>
          <option value={302}>302 — Temporary</option>
        </select>
      </div>
      <div className="flex items-end pb-2">
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="active" defaultChecked={rule?.active ?? true} /> Active
        </label>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${p}-note`}>Note (optional)</label>
        <input id={`${p}-note`} name="note" maxLength={300} defaultValue={rule?.note ?? ""} placeholder="Why this redirect exists" className="input" />
      </div>
    </div>
  );
}

export function NewRedirectButton() {
  return (
    <ActionDialog
      action={saveRedirectAction}
      trigger={
        <>
          <Plus className="h-4 w-4" /> Add redirect
        </>
      }
      title="New URL redirect"
      confirmLabel="Create redirect"
    >
      <RedirectFields />
    </ActionDialog>
  );
}

export function RedirectActions({ rule }: { rule: RedirectRule }) {
  return (
    <div className="flex justify-end gap-0.5">
      <ActionDialog
        action={saveRedirectAction}
        trigger={<Pencil className="h-4 w-4" aria-hidden />}
        triggerLabel={`Edit redirect ${rule.fromPath}`}
        triggerClassName="btn btn-ghost h-8 w-8 p-0"
        title="Edit URL redirect"
        confirmLabel="Save"
      >
        <RedirectFields rule={rule} />
      </ActionDialog>
      <ActionDialog
        action={deleteRedirectAction}
        fields={{ id: rule.id }}
        trigger={<Trash2 className="h-4 w-4 text-red-600" aria-hidden />}
        triggerLabel={`Delete redirect ${rule.fromPath}`}
        triggerClassName="btn btn-ghost h-8 w-8 p-0"
        title="Delete redirect"
        confirmLabel="Delete"
        danger
      >
        <p>
          Remove the redirect from <code>{rule.fromPath}</code> to <code>{rule.toPath}</code>? Visitors to the old path will see a 404 unless another page uses that path.
        </p>
      </ActionDialog>
    </div>
  );
}
