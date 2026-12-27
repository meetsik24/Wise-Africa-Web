"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FormMessage, Modal, SubmitButton } from "@/components/admin/forms";
// Type-only import: action-result.ts pulls in server-only auth code.
import type { ActionResult } from "@/lib/action-result";

export const initialActionState: ActionResult = { ok: true };
import { toast } from "./toast";

export type FormAction = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

/** Shows the result message as soon as it arrives, even if the save removes the form from the screen. */
function withToast(action: FormAction, toastErrors: boolean): FormAction {
  return async (prev, fd) => {
    const result = await action(prev, fd);
    if (result?.ok && result.message) toast(result.message);
    if (toastErrors && result && !result.ok) toast(result.error, "error");
    return result;
  };
}

/**
 * Button → modal with a form bound to a server action (useActionState).
 * Errors stay in the modal; success closes it and shows a toast.
 */
export function ActionDialog({
  action,
  fields,
  trigger,
  triggerClassName = "btn btn-outline",
  triggerLabel,
  title,
  children,
  confirmLabel = "Confirm",
  danger,
  encType,
}: {
  action: FormAction;
  fields?: Record<string, string | number>;
  trigger: ReactNode;
  triggerClassName?: string;
  /** Accessible name / tooltip for icon-only triggers. */
  triggerLabel?: string;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  encType?: "multipart/form-data";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        onClick={() => setOpen(true)}
        aria-label={triggerLabel}
        title={triggerLabel}
      >
        {trigger}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        {open && (
          <DialogForm
            action={action}
            fields={fields}
            confirmLabel={confirmLabel}
            danger={danger}
            encType={encType}
            onCancel={() => setOpen(false)}
            onDone={() => setOpen(false)}
          >
            {children}
          </DialogForm>
        )}
      </Modal>
    </>
  );
}

function DialogForm({
  action,
  fields,
  children,
  confirmLabel,
  danger,
  encType,
  onCancel,
  onDone,
}: {
  action: FormAction;
  fields?: Record<string, string | number>;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  encType?: "multipart/form-data";
  onCancel: () => void;
  onDone: () => void;
}) {
  const [state, formAction] = useActionState(withToast(action, false), initialActionState);
  useResultEffect(state, (s) => {
    if (s.ok) onDone();
  });
  return (
    <form action={formAction} encType={encType} className="space-y-4">
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children && <div className="space-y-3 text-sm text-slate-600">{children}</div>}
      {!state.ok && <FormMessage state={state} />}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-outline" onClick={onCancel}>
          Cancel
        </button>
        <SubmitButton className={danger ? "btn btn-danger" : "btn btn-primary"} pendingText="Working…">
          {confirmLabel}
        </SubmitButton>
      </div>
    </form>
  );
}

/** Runs `fn` once per new action result (not on the initial state). */
export function useResultEffect(state: ActionResult, fn: (s: ActionResult) => void) {
  const handled = useRef(state);
  const cb = useRef(fn);
  useEffect(() => {
    cb.current = fn;
  });
  useEffect(() => {
    if (state === handled.current) return;
    handled.current = state;
    cb.current(state);
  }, [state]);
}

/**
 * onSubmit handler that runs a form action without React's automatic form reset.
 * The reset would wipe typed text after a validation error and revert <select> values after a save.
 */
export function submitWithoutReset(dispatch: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(fd));
  };
}

/** After a successful save: clear one-off image inputs so the next save does not repeat the upload or removal. */
export function clearImageInputs(form: HTMLFormElement | null) {
  form?.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach((i) => (i.value = ""));
  form?.querySelectorAll<HTMLInputElement>('input[name="removeImage"]').forEach((i) => (i.checked = false));
}

/** Small inline form (no modal) bound to an action; toasts the result. */
export function InlineActionForm({
  action,
  fields,
  children,
  className,
  encType,
}: {
  action: FormAction;
  fields?: Record<string, string | number>;
  children: ReactNode;
  className?: string;
  encType?: "multipart/form-data";
}) {
  const [, formAction] = useActionState(withToast(action, true), initialActionState);
  return (
    <form action={formAction} className={className} encType={encType}>
      {fields && Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
    </form>
  );
}
