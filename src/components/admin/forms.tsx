"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionResult } from "@/lib/action-result";

export function SubmitButton({
  children,
  pendingText = "Saving…",
  className = "btn btn-primary",
  ...rest
}: { children: ReactNode; pendingText?: string; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || rest.disabled} className={className} {...rest}>
      {pending ? pendingText : children}
    </button>
  );
}

export function FormMessage({ state }: { state: ActionResult | undefined }) {
  if (!state) return null;
  if (!state.ok)
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        {state.error}
        {state.fieldErrors && Object.keys(state.fieldErrors).length > 1 && (
          <ul className="mt-1 list-disc pl-5">
            {Object.entries(state.fieldErrors).map(([k, v]) => (
              <li key={k}>
                {k}: {v.join(", ")}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  if (state.message)
    return (
      <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
        {state.message}
      </div>
    );
  return null;
}

export function Field({
  label,
  name,
  error,
  hint,
  children,
  required,
}: {
  label: string;
  name?: string;
  error?: string[];
  hint?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
        {required && <span className="text-red-600"> *</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error.join(", ")}</p>}
    </div>
  );
}

/** Accessible modal using <dialog>. */
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(92vw,560px)] rounded-xl p-0 shadow-xl backdrop:bg-slate-900/40"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-navy-900">{title}</h2>
        <button type="button" onClick={onClose} className="btn btn-ghost px-2" aria-label="Close">
          ×
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

/**
 * Button that asks for confirmation, then submits the given server action with hidden fields.
 */
export function ConfirmButton({
  action,
  fields,
  label,
  title,
  message,
  confirmLabel = "Confirm",
  className = "btn btn-outline",
  danger,
}: {
  action: (fd: FormData) => void | Promise<void>;
  fields: Record<string, string | number>;
  label: ReactNode;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  className?: string;
  danger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <div className="text-sm text-slate-600">{message}</div>
        <form
          action={async (fd) => {
            await action(fd);
            setOpen(false);
          }}
          className="mt-5 flex justify-end gap-2"
        >
          {Object.entries(fields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <SubmitButton className={danger ? "btn btn-danger" : "btn btn-primary"} pendingText="Working…">
            {confirmLabel}
          </SubmitButton>
        </form>
      </Modal>
    </>
  );
}
