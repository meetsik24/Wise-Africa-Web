"use client";

import { createContext, startTransition, useActionState, useContext, type FormEvent, type ReactNode } from "react";
import { FormMessage } from "@/components/admin/forms";
import type { ActionResult } from "@/lib/action-result";

// Defined locally: importing values from action-result would pull server-only auth code into the client bundle.
const initialActionState: ActionResult = { ok: true };

export type FormAction = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

const PendingContext = createContext(false);

/**
 * Bind a form to a server action without React's automatic form reset, so typed values survive
 * validation errors. Returns [state, onSubmit, pending].
 */
export function useOpsAction(action: FormAction, opts: { confirm?: string } = {}) {
  const [state, dispatch, pending] = useActionState(action, initialActionState);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (opts.confirm && !window.confirm(opts.confirm)) return;
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(fd));
  };
  return [state, onSubmit, pending] as const;
}

/** Submit button that reflects the pending state of the surrounding ActionForm. */
export function PendingSubmit({
  children,
  className = "btn btn-primary",
  pendingText = "Saving…",
  name,
  value,
}: {
  children: ReactNode;
  className?: string;
  pendingText?: string;
  name?: string;
  value?: string;
}) {
  const pending = useContext(PendingContext);
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {pending ? pendingText : children}
    </button>
  );
}

/** A <form> bound to an OPS server action, showing its success/error message. */
export function ActionForm({
  action,
  children,
  className = "space-y-4",
  submitLabel,
  submitClassName = "btn btn-primary",
  pendingText,
  messagePosition = "bottom",
  confirm,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  submitLabel?: ReactNode;
  submitClassName?: string;
  pendingText?: string;
  messagePosition?: "top" | "bottom";
  confirm?: string;
}) {
  const [state, onSubmit, pending] = useOpsAction(action, { confirm });
  return (
    <PendingContext.Provider value={pending}>
      <form onSubmit={onSubmit} className={className}>
        {messagePosition === "top" && <FormMessage state={state} />}
        {children}
        {submitLabel && (
          <div>
            <PendingSubmit className={submitClassName} pendingText={pendingText}>
              {submitLabel}
            </PendingSubmit>
          </div>
        )}
        {messagePosition === "bottom" && <FormMessage state={state} />}
      </form>
    </PendingContext.Provider>
  );
}

/** Single button submitting hidden fields to an action; optional browser confirmation. */
export function ActionButton({
  action,
  fields,
  label,
  className = "btn btn-outline",
  confirm,
  pendingText = "…",
}: {
  action: FormAction;
  fields: Record<string, string | number>;
  label: ReactNode;
  className?: string;
  confirm?: string;
  pendingText?: string;
}) {
  const [state, onSubmit, pending] = useOpsAction(action, { confirm });
  return (
    <form onSubmit={onSubmit} className="inline-flex flex-col items-start gap-1">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className} disabled={pending}>
        {pending ? pendingText : label}
      </button>
      {!state.ok && (
        <span role="alert" className="max-w-xs text-xs text-red-600">
          {state.error}
        </span>
      )}
    </form>
  );
}
