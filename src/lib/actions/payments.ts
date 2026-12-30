"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { assertPermission } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import { getBaseUrl, GatewayNotConfiguredError } from "@/lib/gateway";
import {
  PaymentError,
  cancelPaymentLinkCore,
  createPaymentLinkCore,
  markRefundCore,
  recordManualPaymentCore,
  reconcilePayment as reconcileCore,
  type CreatedLink,
} from "@/lib/gateway/service";
import { formatMoney } from "@/lib/format";

const id = z.coerce.number().int().positive();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
  .refine((s) => !Number.isNaN(Date.parse(s)), "Use a valid date")
  .refine((s) => s <= new Date(Date.now() + 86400_000).toISOString().slice(0, 10), "Date can't be in the future");
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => (s ? s : null));
const money = z.coerce
  .number({ message: "Enter an amount" })
  .positive("Amount must be greater than zero")
  .max(10_000_000)
  .refine((n) => Math.round(n * 100) === n * 100 || Math.abs(Math.round(n * 100) - n * 100) < 1e-6, "At most 2 decimals");

/** Convert domain errors into friendly action results. */
async function guarded<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  return runAction(async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof PaymentError || e instanceof GatewayNotConfiguredError) return { ok: false, error: e.message };
      throw e;
    }
  });
}

async function bookingIdOfPayment(paymentId: number) {
  const [p] = await db.select({ bookingId: payments.bookingId }).from(payments).where(eq(payments.id, paymentId)).limit(1);
  return p?.bookingId ?? null;
}

function revalidate(bookingId: number | null, paymentId?: number) {
  revalidatePath("/admin/payments");
  if (paymentId) revalidatePath(`/admin/payments/${paymentId}`);
  if (bookingId) revalidatePath(`/admin/bookings/${bookingId}`);
  revalidatePath("/admin/bookings");
}

// ---------------------------------------------------------------------------------------------
// Payment links
// ---------------------------------------------------------------------------------------------

const createLinkSchema = z.object({
  bookingId: id,
  amount: z.coerce.number().int("Online payment amounts must be whole numbers (no cents)").positive("Amount must be greater than zero").max(10_000_000).optional(),
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
  note: optText(500),
});

/** Programmatic API: create a payment link for a booking (amount defaults to deposit or balance). */
export async function createPaymentLink(
  bookingId: number,
  amount?: number,
  opts?: { expiresInDays?: number; note?: string },
): Promise<ActionResult<CreatedLink>> {
  return guarded(async () => {
    const user = await assertPermission("payments:create_link");
    const input = createLinkSchema.parse({ bookingId, amount, expiresInDays: opts?.expiresInDays, note: opts?.note });
    const link = await createPaymentLinkCore({ ...input, userId: user.id, baseUrl: await getBaseUrl() });
    revalidate(input.bookingId, link.paymentId);
    return {
      ok: true,
      message: `Payment link for ${formatMoney(link.amount, link.currency)} created. Share it with the customer.`,
      data: link,
    };
  });
}

/** useActionState form wrapper for createPaymentLink. */
export async function createPaymentLinkAction(_prev: ActionResult<CreatedLink>, fd: FormData): Promise<ActionResult<CreatedLink>> {
  const amountRaw = String(fd.get("amount") ?? "").trim();
  return createPaymentLink(Number(fd.get("bookingId")), amountRaw === "" ? undefined : Number(amountRaw), {
    expiresInDays: Number(fd.get("expiresInDays") || 7),
    note: String(fd.get("note") ?? ""),
  });
}

export async function cancelPaymentLink(paymentId: number): Promise<ActionResult> {
  return guarded(async () => {
    const user = await assertPermission("payments:create_link");
    const pid = id.parse(paymentId);
    const message = await cancelPaymentLinkCore(pid, user.id);
    revalidate(await bookingIdOfPayment(pid), pid);
    return { ok: true, message };
  });
}

export async function cancelPaymentLinkAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return cancelPaymentLink(Number(fd.get("paymentId")));
}

/** Re-query the gateway for a payment (server-to-server) and apply/close it accordingly. */
export async function reconcilePayment(paymentId: number): Promise<ActionResult<{ outcome: string }>> {
  return guarded(async () => {
    const user = await assertPermission("payments:view");
    const pid = id.parse(paymentId);
    const outcome = await reconcileCore(pid, "admin_reconcile", { userId: user.id, force: true });
    revalidate(await bookingIdOfPayment(pid), pid);
    const label: Record<string, string> = {
      applied: "Payment confirmed by the provider and applied to the booking.",
      already_applied: "Already recorded — nothing to do.",
      still_pending: "The provider still reports the checkout as pending.",
      no_attempts: "The customer hasn't started a payment on this link yet.",
      amount_mismatch: "The provider reports a different amount/currency — NOT applied. Please review.",
      duplicate_charge: "A second checkout on this link was also paid — refund it in the provider dashboard (not counted twice).",
      attempt_failed: "The latest checkout failed; the link stays open for another try.",
      attempt_cancelled: "The latest checkout was cancelled; the link stays open for another try.",
      attempt_expired: "The latest checkout expired; the link stays open for another try.",
      link_expired: "The link has expired and was closed.",
      gateway_error: "Could not reach the payment provider. Try again later.",
      not_gateway_payment: "This is not an online payment.",
    };
    return { ok: outcome !== "gateway_error", ...(outcome === "gateway_error" ? { error: label[outcome] } : { message: label[outcome] ?? `Status: ${outcome.replace(/_/g, " ")}.` }), data: { outcome } } as ActionResult<{ outcome: string }>;
  });
}

export async function reconcilePaymentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return reconcilePayment(Number(fd.get("paymentId")));
}

// ---------------------------------------------------------------------------------------------
// Manual payments and refunds
// ---------------------------------------------------------------------------------------------

const manualSchema = z.object({
  bookingId: id,
  provider: z.enum(["cash", "bank", "mobile_money", "other"], { message: "Choose a payment method" }),
  amount: money,
  reference: optText(160),
  paidOn: isoDate,
  notes: optText(1000),
});

export async function recordManualPayment(input: z.input<typeof manualSchema>): Promise<ActionResult<{ paymentId: number }>> {
  return guarded(async () => {
    const user = await assertPermission("payments:record");
    const data = manualSchema.parse(input);
    const res = await recordManualPaymentCore({ ...data, userId: user.id });
    revalidate(data.bookingId, res.paymentId);
    return { ok: true, message: "Payment recorded.", data: { paymentId: res.paymentId } };
  });
}

export async function recordManualPaymentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return recordManualPayment({
    bookingId: String(fd.get("bookingId") ?? ""),
    provider: String(fd.get("provider") ?? "") as "cash",
    amount: String(fd.get("amount") ?? ""),
    reference: String(fd.get("reference") ?? ""),
    paidOn: String(fd.get("paidOn") ?? ""),
    notes: String(fd.get("notes") ?? ""),
  });
}

const refundSchema = z.object({
  paymentId: id,
  amount: money,
  reference: optText(160),
  refundedOn: isoDate,
  reason: z.string().trim().min(3, "Give a reason").max(1000),
});

/** Record a refund (bookkeeping only; the refund itself is made in the gateway/bank portal). */
export async function markRefund(input: z.input<typeof refundSchema>): Promise<ActionResult<{ refundId: number }>> {
  return guarded(async () => {
    const user = await assertPermission("payments:refund");
    const data = refundSchema.parse(input);
    const res = await markRefundCore({ ...data, userId: user.id });
    revalidate(await bookingIdOfPayment(data.paymentId), data.paymentId);
    return {
      ok: true,
      message: `Refund recorded.${res.bookingStatus === "refunded" ? " Booking is now fully refunded." : ""}`,
      data: { refundId: res.refundId },
    };
  });
}

export async function markRefundAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  return markRefund({
    paymentId: String(fd.get("paymentId") ?? ""),
    amount: String(fd.get("amount") ?? ""),
    reference: String(fd.get("reference") ?? ""),
    refundedOn: String(fd.get("refundedOn") ?? ""),
    reason: String(fd.get("reason") ?? ""),
  });
}
