"use client";

import { startTransition, useActionState, useRef, useEffect } from "react";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";
import { submitContactMessage, type ContactFormState } from "@/lib/actions/public";

const initial: ContactFormState = { ok: true };

export function ContactForm() {
  const [state, formAction, pending] = useActionState(submitContactMessage, initial);
  const formRef = useRef<HTMLFormElement>(null);
  const sent = state.ok && Boolean(state.message);
  const errors = !state.ok ? (state.fieldErrors ?? {}) : {};
  const err = (k: string) => errors[k]?.[0];

  useEffect(() => {
    if (sent) formRef.current?.reset();
  }, [sent, state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className="space-y-5"
    >
      {!state.ok && (
        <div role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{state.error}</p>
        </div>
      )}
      {sent && (
        <div role="status" className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{state.message}</p>
        </div>
      )}

      <div className="absolute -left-[10000px] h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="c-website">Leave this field empty</label>
        <input id="c-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className="label">
            Name <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <input id="c-name" name="name" required maxLength={160} autoComplete="name" className="input" aria-invalid={Boolean(err("name"))} />
          {err("name") && <p className="mt-1 text-sm text-red-700">{err("name")}</p>}
        </div>
        <div>
          <label htmlFor="c-email" className="label">
            Email <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <input id="c-email" name="email" type="email" required maxLength={200} autoComplete="email" className="input" aria-invalid={Boolean(err("email"))} />
          {err("email") && <p className="mt-1 text-sm text-red-700">{err("email")}</p>}
        </div>
        <div>
          <label htmlFor="c-phone" className="label">
            Phone / WhatsApp
          </label>
          <input id="c-phone" name="phone" type="tel" maxLength={40} autoComplete="tel" className="input" />
          {err("phone") && <p className="mt-1 text-sm text-red-700">{err("phone")}</p>}
        </div>
        <div>
          <label htmlFor="c-subject" className="label">
            Subject
          </label>
          <input id="c-subject" name="subject" maxLength={200} className="input" placeholder="e.g. Private safari for 4" />
        </div>
      </div>
      <div>
        <label htmlFor="c-message" className="label">
          Message <span className="text-red-600" aria-hidden="true">*</span>
        </label>
        <textarea id="c-message" name="message" required rows={6} minLength={10} maxLength={5000} className="input" aria-invalid={Boolean(err("message"))} />
        {err("message") && <p className="mt-1 text-sm text-red-700">{err("message")}</p>}
      </div>
      <button type="submit" className="btn btn-primary px-6 py-3" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
