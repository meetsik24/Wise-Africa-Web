"use client";

import { useActionState, useState } from "react";
import { Link2, Wallet } from "lucide-react";
import { Field, FormMessage, Modal, SubmitButton } from "@/components/admin/forms";
import type { ActionResult } from "@/lib/action-result";
import {
  cancelPaymentLinkAction,
  createPaymentLinkAction,
  markRefundAction,
  reconcilePaymentAction,
  recordManualPaymentAction,
} from "@/lib/actions/payments";
import type { CreatedLink } from "@/lib/gateway/service";
import { ShareLink } from "./share-link";
import { linkMessage } from "./link-message";

function today() {
  return new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10); // EAT
}

export function CreateLinkForm({
  bookingId,
  canCreate,
  reason,
  suggested,
  currency,
  balanceLabel,
  depositHint,
  customer,
  bookingRef,
  packageName,
}: {
  bookingId: number;
  canCreate: boolean;
  reason?: string;
  suggested: number;
  currency: string;
  balanceLabel: string;
  depositHint: string;
  customer: { name: string; whatsapp: string | null; email: string | null };
  bookingRef: string;
  packageName: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ActionResult<CreatedLink>, FormData>(createPaymentLinkAction, { ok: true });
  const created = state.ok ? state.data : undefined;
  return (
    <>
      <button type="button" className="btn btn-primary" disabled={!canCreate} title={reason} onClick={() => setOpen(true)}>
        <Link2 className="h-4 w-4" /> Create payment link
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Create payment link">
        {created ? (
          <div className="space-y-4">
            <FormMessage state={state} />
            <div className="rounded-lg bg-slate-50 p-3 text-sm break-all text-navy-900">{created.payUrl}</div>
            <ShareLink
              url={created.payUrl}
              whatsapp={customer.whatsapp}
              email={customer.email}
              subject={`WiseAfrica payment link — booking ${bookingRef}`}
              message={linkMessage({
                customerName: customer.name,
                bookingRef,
                packageName,
                amountLabel: `${created.currency} ${created.amount}`,
                url: created.payUrl,
                expires: new Date(created.expiresAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
              })}
            />
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Done
            </button>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="bookingId" value={bookingId} />
            <FormMessage state={state} />
            <Field label={`Amount (${currency})`} name="amount" hint={`${depositHint} Balance due: ${balanceLabel}. Whole numbers only.`} error={state.ok ? undefined : state.fieldErrors?.amount}>
              <input id="amount" name="amount" type="number" min={1} step={1} defaultValue={suggested || ""} className="input" required />
            </Field>
            <Field label="Link valid for (days)" name="expiresInDays" hint="The customer's checkout itself is created when they click Pay.">
              <input id="expiresInDays" name="expiresInDays" type="number" min={1} max={30} defaultValue={7} className="input" />
            </Field>
            <Field label="Internal note (optional)" name="note">
              <input id="note" name="note" maxLength={500} className="input" />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <SubmitButton pendingText="Creating…">Create link</SubmitButton>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

export function ManualPaymentForm({ bookingId, currency, balanceLabel, disabledReason }: { bookingId: number; currency: string; balanceLabel: string; disabledReason?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ActionResult, FormData>(recordManualPaymentAction, { ok: true });
  const fe = state.ok ? undefined : state.fieldErrors;
  return (
    <>
      <button type="button" className="btn btn-outline" disabled={!!disabledReason} title={disabledReason} onClick={() => setOpen(true)}>
        <Wallet className="h-4 w-4" /> Record manual payment
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record manual payment">
        <form action={action} className="space-y-4">
          <input type="hidden" name="bookingId" value={bookingId} />
          <FormMessage state={state} />
          <p className="text-xs text-slate-500">Only record money you have actually received and checked (bank statement, cash receipt, mobile money SMS). Balance due: {balanceLabel}.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Method" name="provider" required error={fe?.provider}>
              <select id="provider" name="provider" className="input" required defaultValue="">
                <option value="" disabled>
                  Choose…
                </option>
                <option value="cash">Cash</option>
                <option value="bank">Bank transfer</option>
                <option value="mobile_money">Mobile money</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label={`Amount (${currency})`} name="amount" required error={fe?.amount}>
              <input id="amount" name="amount" type="number" min={0.01} step={0.01} className="input" required />
            </Field>
            <Field label="Date received" name="paidOn" required error={fe?.paidOn}>
              <input id="paidOn" name="paidOn" type="date" defaultValue={today()} max={today()} className="input" required />
            </Field>
            <Field label="Reference" name="reference" hint="Bank slip, M-Pesa code, receipt no." error={fe?.reference}>
              <input id="reference" name="reference" maxLength={160} className="input" />
            </Field>
          </div>
          <Field label="Notes" name="notes" error={fe?.notes}>
            <textarea id="notes" name="notes" rows={2} maxLength={1000} className="input" />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>
              Close
            </button>
            <SubmitButton pendingText="Recording…">Record payment</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function RefundForm({ paymentId, currency, maxLabel, maxAmount }: { paymentId: number; currency: string; maxLabel: string; maxAmount: number }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ActionResult, FormData>(markRefundAction, { ok: true });
  const fe = state.ok ? undefined : state.fieldErrors;
  return (
    <>
      <button type="button" className="btn btn-outline" onClick={() => setOpen(true)}>
        Record refund
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Record refund">
        <form action={action} className="space-y-4">
          <input type="hidden" name="paymentId" value={paymentId} />
          <FormMessage state={state} />
          <p className="text-xs text-slate-500">
            This records a refund you have already made (PayGrid dashboard, bank or cash). PayGrid has no refund API — no money is moved from here. Refundable:{" "}
            {maxLabel}.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Amount (${currency})`} name="amount" required error={fe?.amount}>
              <input id="amount" name="amount" type="number" min={0.01} max={maxAmount} step={0.01} defaultValue={maxAmount} className="input" required />
            </Field>
            <Field label="Refund date" name="refundedOn" required error={fe?.refundedOn}>
              <input id="refundedOn" name="refundedOn" type="date" defaultValue={today()} max={today()} className="input" required />
            </Field>
          </div>
          <Field label="Refund reference" name="reference" error={fe?.reference}>
            <input id="reference" name="reference" maxLength={160} className="input" />
          </Field>
          <Field label="Reason" name="reason" required error={fe?.reason}>
            <textarea id="reason" name="reason" rows={2} minLength={3} maxLength={1000} className="input" required />
          </Field>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>
              Close
            </button>
            <SubmitButton className="btn btn-danger" pendingText="Recording…">
              Record refund
            </SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Small inline action (reconcile / cancel link) with result message. */
export function InlineAction({ kind, paymentId, confirm }: { kind: "reconcile" | "cancel"; paymentId: number; confirm?: string }) {
  const [state, action] = useActionState<ActionResult, FormData>(kind === "reconcile" ? reconcilePaymentAction : cancelPaymentLinkAction, { ok: true });
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="space-y-2"
    >
      <input type="hidden" name="paymentId" value={paymentId} />
      <SubmitButton className={kind === "cancel" ? "btn btn-outline text-red-700" : "btn btn-outline"} pendingText={kind === "reconcile" ? "Checking…" : "Cancelling…"}>
        {kind === "reconcile" ? "Re-check with PayGrid" : "Cancel link"}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
