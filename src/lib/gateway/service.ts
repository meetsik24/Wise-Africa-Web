import "server-only";
import { createHash } from "node:crypto";
import { and, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  bookingEvents,
  bookings,
  customers,
  notifications,
  payments,
  type BookingStatus,
  type Payment,
} from "@/db/schema";
import { clientIp } from "@/lib/auth";
import { statusAfterPayment } from "@/lib/booking-status";
import { getSettings } from "@/lib/server/common";
import { formatMoney } from "@/lib/format";
import { getActiveGateway, getGatewayFor, webhookUrl } from "./index";
import { ONLINE_PROVIDERS, isOnlineProvider, providerName } from "./providers";
import { TERMINAL_STATES, type BillingDetails, type CheckoutMethod, type GatewayPaymentState, type PaymentGateway } from "./types";
import {
  LINKABLE_STATUSES,
  PRE_PAYMENT_STATUSES,
  centsToString,
  newOrderId,
  newPublicToken,
  statusAfterRefund,
  suggestedLinkAmount,
  toCents,
} from "./util";

/*
 * DATA MODEL (no schema change)
 * -----------------------------
 * One `payments` row per payment link created by staff (provider = 'pesapal' or 'paygrid';
 * the notes below describe PayGrid, Pesapal works the same way with its order_tracking_id):
 *   - public_token       long-lived secret for /pay/<token> (our link; PayGrid URLs die after ~30 min)
 *   - provider_order_id  stable link reference, e.g. "WA12-K3J9X2QF"
 *   - expires_at         OUR link expiry (default 7 days)
 *   - raw_payload.attempts[]  one entry per PayGrid payment created just-in-time when the customer
 *                        clicks Pay: { n, reference: "<provider_order_id>-<n>", idempotency_key,
 *                        method, provider_payment_id (PayGrid UUID), state, checkout_url, ... }
 *   - provider_trans_id  PayGrid payment id of the latest / the applied attempt
 *   - applied_at         set exactly once (FOR UPDATE) when a verified attempt is applied. If a
 *                        second attempt of the same link also completes (customer paid twice) it is
 *                        NOT applied; staff get a "duplicate charge" notification to refund it.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class PaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentError";
  }
}

export type AttemptState = GatewayPaymentState | "creating" | "create_failed";

export interface Attempt {
  n: number;
  reference: string;
  idempotency_key: string;
  method: CheckoutMethod;
  provider_payment_id: string | null;
  state: AttemptState;
  checkout_url: string | null;
  phone: string | null;
  country: string | null;
  created_at: string;
  last_checked_at: string | null;
  refreshed?: boolean;
  error?: string | null;
  duplicate_flagged?: boolean;
}

const ATTEMPT_REUSE_MS = 25 * 60 * 1000; // PayGrid payment_url lives ~30 min
const RECHECK_THROTTLE_MS = 15 * 1000; // PayGrid rate limit: 60 req/min per key
const REFRESH_AFTER_MS = 90 * 1000; // one live upstream /refresh after this age

async function requestIp(): Promise<string | null> {
  try {
    const ip = await clientIp();
    return ip === "unknown" ? null : ip;
  } catch {
    return null; // outside a request (scripts, cron)
  }
}

async function txAudit(tx: Tx, userId: number | null, action: string, entity: string, entityId: string | number, diff: unknown, ip: string | null) {
  await tx.insert(auditLogs).values({ userId, action, entity, entityId: String(entityId), diff: diff as object, ip });
}

export function rawObj(p: Pick<Payment, "rawPayload">): Record<string, unknown> {
  const r = p.rawPayload;
  return r && typeof r === "object" && !Array.isArray(r) ? { ...(r as Record<string, unknown>) } : {};
}

export function attemptsOf(p: Pick<Payment, "rawPayload">): Attempt[] {
  const a = rawObj(p).attempts;
  return Array.isArray(a) ? (a as Attempt[]).map((x) => ({ ...x })) : [];
}

export function latestAttempt(p: Pick<Payment, "rawPayload">): Attempt | null {
  const a = attemptsOf(p);
  return a.length ? a[a.length - 1] : null;
}

function isExpired(p: Pick<Payment, "expiresAt">, now = new Date()) {
  return !!p.expiresAt && p.expiresAt.getTime() <= now.getTime();
}

function idempotencyKeyFor(p: Pick<Payment, "id" | "publicToken">, n: number) {
  // Derived from our row (never exposes the public token itself); stable per attempt number.
  const h = createHash("sha256").update(`${p.id}:${p.publicToken}`).digest("hex").slice(0, 32);
  return `wa-${h}-${n}`;
}

/** Add a verified amount to a booking (row-locked) and move its status via statusAfterPayment. */
async function addToBooking(tx: Tx, bookingId: number, cents: number, message: string, userId: number | null) {
  const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for("update");
  if (!b) throw new PaymentError("Booking not found.");
  const newPaidCents = toCents(b.amountPaid) + cents;
  const to = statusAfterPayment(b.status, Number(b.confirmedTotal ?? 0), newPaidCents / 100);
  await tx.update(bookings).set({ amountPaid: centsToString(newPaidCents), status: to }).where(eq(bookings.id, bookingId));
  await tx.insert(bookingEvents).values({
    bookingId,
    userId,
    type: "payment",
    fromStatus: to !== b.status ? b.status : null,
    toStatus: to !== b.status ? to : null,
    message,
  });
  return { booking: b, from: b.status, to, newPaid: newPaidCents / 100 };
}

// =====================================================================================
// Applying a verified payment (idempotent)
// =====================================================================================

export interface Verification {
  /** Provider payment id that the provider confirmed as completed (server-to-server). */
  providerPaymentId: string;
  amount: number | string | null;
  currency: string | null;
  providerReference?: string | null;
  channel?: string | null;
  raw?: unknown;
  source: string; // webhook | return_page | admin_reconcile | cron | admin_cancel
}

export type ApplyResult =
  | { applied: true; bookingStatus: BookingStatus }
  | { applied: false; reason: "already_applied" | "duplicate_charge" | "amount_mismatch" | "not_found" | "not_applicable" };

/**
 * Apply a provider-verified payment exactly once. Locks the payment row (FOR UPDATE); if
 * `applied_at` is already set this is a no-op. The confirmed provider payment must be one of this
 * link's attempts and its amount/currency must equal what we asked for.
 */
export async function applyVerifiedPayment(paymentId: number, v: Verification, userId: number | null = null): Promise<ApplyResult> {
  const ip = await requestIp();
  const result = await db.transaction(async (tx): Promise<ApplyResult & { notice?: [string, string, string] }> => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) return { applied: false, reason: "not_found" };
    const raw = rawObj(p);
    const attempts = attemptsOf(p);
    const att = attempts.find((a) => a.provider_payment_id === v.providerPaymentId);
    if (!att) return { applied: false, reason: "not_applicable" };
    att.state = "completed";
    att.last_checked_at = new Date().toISOString();

    if (p.appliedAt) {
      if (p.providerTransId === v.providerPaymentId) return { applied: false, reason: "already_applied" };
      // A second attempt of the same link was also paid: never double count, flag for refund.
      const first = !att.duplicate_flagged;
      att.duplicate_flagged = true;
      raw.attempts = attempts;
      await tx.update(payments).set({ rawPayload: raw }).where(eq(payments.id, p.id));
      if (!first) return { applied: false, reason: "duplicate_charge" };
      await txAudit(tx, null, "payment.duplicate_charge", "payment", p.id, { providerPaymentId: v.providerPaymentId, amount: v.amount, currency: v.currency }, ip);
      return {
        applied: false,
        reason: "duplicate_charge",
        notice: [
          "Duplicate charge — refund needed",
          `Link ${p.providerOrderId} was paid twice (second ${providerName(p.provider)} payment ${v.providerPaymentId}, ${v.currency ?? ""} ${v.amount ?? ""}). Only the first was counted. Refund the duplicate in the ${providerName(p.provider)} dashboard.`,
          `/admin/payments/${p.id}`,
        ],
      };
    }
    if (p.status === "refunded") return { applied: false, reason: "not_applicable" };

    const amountOk = v.amount !== null && v.amount !== undefined && toCents(v.amount) === toCents(p.amount);
    const currencyOk = !!v.currency && v.currency.toUpperCase() === p.currency.toUpperCase();
    if (!amountOk || !currencyOk) {
      const first = !raw.mismatch;
      raw.mismatch = { at: new Date().toISOString(), providerPaymentId: v.providerPaymentId, reported: { amount: v.amount, currency: v.currency }, source: v.source };
      raw.attempts = attempts;
      await tx.update(payments).set({ rawPayload: raw }).where(eq(payments.id, p.id));
      if (!first) return { applied: false, reason: "amount_mismatch" };
      await txAudit(tx, null, "payment.amount_mismatch", "payment", p.id, raw.mismatch, ip);
      return {
        applied: false,
        reason: "amount_mismatch",
        notice: [
          "Payment needs review: amount mismatch",
          `Link ${p.providerOrderId}: ${providerName(p.provider)} reported ${v.currency ?? "?"} ${v.amount ?? "?"}, expected ${formatMoney(p.amount, p.currency)}. Not applied.`,
          `/admin/payments/${p.id}`,
        ],
      };
    }

    const now = new Date();
    raw.attempts = attempts;
    raw.verified = { source: v.source, at: now.toISOString(), attempt: att.n, provider_payment_id: v.providerPaymentId, status: v.raw ?? null };
    const wasStatus = p.status;
    await tx
      .update(payments)
      .set({
        status: "completed",
        providerTransId: v.providerPaymentId,
        providerReference: v.providerReference ?? p.providerReference,
        channel: v.channel ?? att.method,
        paymentGatewayUrl: att.checkout_url ?? p.paymentGatewayUrl,
        verifiedAt: now,
        appliedAt: now,
        rawPayload: raw,
      })
      .where(eq(payments.id, p.id));

    const { booking, from, to, newPaid } = await addToBooking(
      tx,
      p.bookingId,
      toCents(p.amount),
      `Online payment received: ${formatMoney(p.amount, p.currency)} (${att.reference}, ${providerName(p.provider)} ${v.providerPaymentId}). Verified server-to-server.`,
      userId,
    );
    await txAudit(
      tx,
      userId,
      "payment.verified",
      "payment",
      p.id,
      {
        source: v.source,
        amount: p.amount,
        currency: p.currency,
        attempt: att.reference,
        providerPaymentId: v.providerPaymentId,
        previousStatus: wasStatus,
        booking: { id: booking.id, amountPaid: [booking.amountPaid, newPaid.toFixed(2)], status: [from, to] },
      },
      ip,
    );
    return {
      applied: true,
      bookingStatus: to,
      notice: [
        `Payment received: ${formatMoney(p.amount, p.currency)}`,
        `Booking ${booking.reference} (${booking.packageName}) — ${wasStatus === "pending" ? "" : `link was ${wasStatus}; `}now ${to.replace(/_/g, " ")}.`,
        `/admin/bookings/${booking.id}`,
      ],
    };
  });
  if (result.notice) {
    await db.insert(notifications).values({ type: "payment", title: result.notice[0], body: result.notice[1], link: result.notice[2] });
  }
  return result.applied ? { applied: true, bookingStatus: result.bookingStatus } : { applied: false, reason: result.reason };
}

/** Record an attempt's latest provider state (row-locked read-modify-write of raw_payload). */
async function saveAttemptState(paymentId: number, providerPaymentId: string, state: AttemptState, extra: Partial<Attempt> = {}) {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) return;
    const attempts = attemptsOf(p);
    const att = attempts.find((a) => a.provider_payment_id === providerPaymentId);
    if (!att) return;
    // forward-only: never move a terminal attempt back to pending
    if (!(TERMINAL_STATES.has(att.state as GatewayPaymentState) && !TERMINAL_STATES.has(state as GatewayPaymentState))) att.state = state;
    Object.assign(att, extra, { last_checked_at: new Date().toISOString() });
    const raw = rawObj(p);
    raw.attempts = attempts;
    await tx.update(payments).set({ rawPayload: raw }).where(eq(payments.id, p.id));
  });
}

/** Close a link (failed/cancelled) — only while it is still pending and unapplied. */
async function markClosed(paymentId: number, status: "failed" | "cancelled", note: string, userId: number | null = null) {
  const ip = await requestIp();
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p || p.status !== "pending" || p.appliedAt) return false;
    const r = rawObj(p);
    r.closed = { status, note, at: new Date().toISOString() };
    await tx.update(payments).set({ status, rawPayload: r }).where(eq(payments.id, p.id));
    await tx.insert(bookingEvents).values({ bookingId: p.bookingId, userId, type: "payment", message: `Payment link ${p.providerOrderId} ${status}: ${note}.` });
    await txAudit(tx, userId, `payment.link_${status}`, "payment", p.id, { note }, ip);
    return true;
  });
}

// =====================================================================================
// Reconciliation: ask the provider (server-to-server) and act on its answer only
// =====================================================================================

export type ReconcileOutcome =
  | "applied"
  | "already_applied"
  | "duplicate_charge"
  | "amount_mismatch"
  | "still_pending"
  | "attempt_failed"
  | "attempt_cancelled"
  | "attempt_expired"
  | "link_expired"
  | "no_attempts"
  | "throttled"
  | "unknown"
  | "gateway_error"
  | "not_gateway_payment"
  | "not_found";

export interface ReconcileOptions {
  userId?: number | null;
  /** Check only this provider payment (webhook), even if we had marked it terminal. */
  providerPaymentId?: string;
  /** Ignore the 15 s per-attempt throttle (admin button, webhook). */
  force?: boolean;
  /** Allow one live upstream /refresh for attempts older than 90 s (return page polling). */
  allowRefresh?: boolean;
}

const RANK: ReconcileOutcome[] = [
  "applied",
  "duplicate_charge",
  "amount_mismatch",
  "already_applied",
  "link_expired",
  "attempt_failed",
  "attempt_cancelled",
  "attempt_expired",
  "gateway_error",
  "still_pending",
  "unknown",
  "throttled",
  "no_attempts",
];

/** Money of a counted payment went back to the customer: tell staff once; they decide what to do with the booking. */
async function flagReversal(paymentId: number) {
  const ip = await requestIp();
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    const raw = p ? rawObj(p) : {};
    if (!p || raw.reversed_at) return;
    raw.reversed_at = new Date().toISOString();
    await tx.update(payments).set({ rawPayload: raw }).where(eq(payments.id, p.id));
    await tx.insert(bookingEvents).values({ bookingId: p.bookingId, type: "payment", message: `${providerName(p.provider)} reports payment ${p.providerOrderId} was reversed.` });
    await txAudit(tx, null, "payment.reversed", "payment", p.id, { providerPaymentId: p.providerTransId }, ip);
    await tx.insert(notifications).values({
      type: "payment",
      title: "Payment reversed: please check",
      body: `${providerName(p.provider)} reports that ${formatMoney(p.amount, p.currency)} for link ${p.providerOrderId} was returned to the customer. The booking still shows it as paid. If this is right, record a refund.`,
      link: `/admin/payments/${p.id}`,
    });
  });
}

async function cancelAtProvider(gateway: PaymentGateway, providerPaymentId: string): Promise<boolean> {
  if (!gateway.cancel) return false;
  return gateway.cancel(providerPaymentId).catch((e: unknown) => {
    console.warn(`[payments] cancel failed: ${e instanceof Error ? e.message : e}`);
    return false;
  });
}

export async function reconcilePayment(paymentId: number, source: string, opts: ReconcileOptions = {}): Promise<ReconcileOutcome> {
  const [p] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!p) return "not_found";
  if (!isOnlineProvider(p.provider) || !p.providerOrderId) return "not_gateway_payment";

  const now = Date.now();
  const all = attemptsOf(p).filter((a) => a.provider_payment_id);
  const targets = opts.providerPaymentId
    ? all.filter((a) => a.provider_payment_id === opts.providerPaymentId)
    : all.filter((a) => !TERMINAL_STATES.has(a.state as GatewayPaymentState)).slice(-3);
  if (p.appliedAt && !opts.providerPaymentId && targets.length === 0) return "already_applied";

  const outcomes: ReconcileOutcome[] = [];
  const gateway = targets.length ? getGatewayFor(p.provider) : null;
  for (const a of targets) {
    if (!opts.force && a.last_checked_at && now - Date.parse(a.last_checked_at) < RECHECK_THROTTLE_MS) {
      outcomes.push("throttled");
      continue;
    }
    const refresh = !!opts.allowRefresh && !a.refreshed && now - Date.parse(a.created_at) > REFRESH_AFTER_MS;
    const st = await gateway!.getStatus(a.provider_payment_id!, { refresh }).catch((e: unknown) => ({
      ok: false as const,
      error: e instanceof Error ? e.message : "status query failed",
    }));
    if (!st.ok) {
      console.warn(`[payments] status query failed for ${a.reference}: ${st.error}`);
      outcomes.push("gateway_error");
      continue;
    }
    if (st.providerPaymentId !== a.provider_payment_id) {
      outcomes.push("unknown");
      continue;
    }
    if (st.state === "completed") {
      const r = await applyVerifiedPayment(
        p.id,
        {
          providerPaymentId: st.providerPaymentId,
          amount: st.amount,
          currency: st.currency,
          providerReference: st.providerReference,
          channel: st.channel,
          raw: st.raw,
          source,
        },
        opts.userId ?? null,
      );
      outcomes.push(r.applied ? "applied" : r.reason === "not_found" || r.reason === "not_applicable" ? "unknown" : r.reason);
      continue;
    }
    if (st.reversed && p.appliedAt && p.providerTransId === st.providerPaymentId) await flagReversal(p.id);
    // Our link has expired: stop an unpaid order from being paid after we close the link.
    if (st.state === "pending" && !p.appliedAt && isExpired(p) && (await cancelAtProvider(gateway!, st.providerPaymentId))) st.state = "cancelled";
    await saveAttemptState(p.id, a.provider_payment_id!, st.state, refresh ? { refreshed: true } : {});
    outcomes.push(
      st.state === "failed" ? "attempt_failed" : st.state === "cancelled" ? "attempt_cancelled" : st.state === "expired" ? "attempt_expired" : st.state === "pending" ? "still_pending" : "unknown",
    );
  }

  // Our own link expiry: close it once no attempt can still complete.
  if (p.status === "pending" && !p.appliedAt && isExpired(p) && !outcomes.includes("applied") && !outcomes.includes("still_pending") && !outcomes.includes("gateway_error")) {
    const [fresh] = await db.select().from(payments).where(eq(payments.id, p.id)).limit(1);
    const live = attemptsOf(fresh).some((a) => a.provider_payment_id && !TERMINAL_STATES.has(a.state as GatewayPaymentState));
    if (!live && (await markClosed(p.id, "cancelled", "link expired"))) outcomes.push("link_expired");
  }
  if (!outcomes.length) return p.appliedAt ? "already_applied" : "no_attempts";
  return RANK.find((o) => outcomes.includes(o)) ?? outcomes[0];
}

/** Cron/admin sweep: re-check pending links with live attempts (older than 2 min) and expire stale links. */
export async function reconcilePendingPayments(limit = 25) {
  const cutoff = new Date(Date.now() - 2 * 60 * 1000);
  const rows = await db
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        inArray(payments.provider, [...ONLINE_PROVIDERS]),
        eq(payments.status, "pending"),
        isNull(payments.appliedAt),
        lt(payments.updatedAt, cutoff),
        // Links nobody has tried to pay have nothing to check; they must not use up the limit.
        or(sql`jsonb_array_length(coalesce(${payments.rawPayload}->'attempts', '[]'::jsonb)) > 0`, lt(payments.expiresAt, new Date())),
      ),
    )
    .orderBy(payments.updatedAt)
    .limit(limit);
  const summary: Record<string, number> = {};
  for (const r of rows) {
    let outcome: string;
    try {
      outcome = await reconcilePayment(r.id, "cron");
    } catch (e) {
      console.error(`[payments] reconcile ${r.id} failed`, e);
      outcome = "error";
    }
    summary[outcome] = (summary[outcome] ?? 0) + 1;
  }
  return { checked: rows.length, summary };
}

/** Find the link a webhook refers to: by our reference, then by PayGrid payment id. */
export async function findPaymentForProvider(providerPaymentId: string | null, reference: string | null): Promise<Payment | null> {
  if (reference && /^[A-Za-z0-9-]{1,60}$/.test(reference)) {
    const base = reference.replace(/-\d+$/, "");
    const [p] = await db.select().from(payments).where(eq(payments.providerOrderId, base)).limit(1);
    if (p && (!providerPaymentId || attemptsOf(p).some((a) => a.provider_payment_id === providerPaymentId))) return p;
  }
  if (providerPaymentId && /^[A-Za-z0-9-]{1,80}$/.test(providerPaymentId)) {
    const [p] = await db
      .select()
      .from(payments)
      .where(
        and(
          inArray(payments.provider, [...ONLINE_PROVIDERS]),
          sql`${payments.rawPayload}->'attempts' @> ${JSON.stringify([{ provider_payment_id: providerPaymentId }])}::jsonb`,
        ),
      )
      .limit(1);
    if (p) return p;
  }
  return null;
}

// =====================================================================================
// Payment links (staff) and checkout attempts (customer, just-in-time)
// =====================================================================================

/** Sum of open (pending, unexpired) online links for a booking. */
async function openLinksCents(tx: Tx | typeof db, bookingId: number) {
  const [row] = await tx
    .select({ s: sql<string>`coalesce(sum(${payments.amount}), 0)` })
    .from(payments)
    .where(
      and(
        eq(payments.bookingId, bookingId),
        inArray(payments.provider, [...ONLINE_PROVIDERS]),
        eq(payments.status, "pending"),
        isNull(payments.appliedAt),
        or(isNull(payments.expiresAt), gt(payments.expiresAt, new Date())),
      ),
    );
  return toCents(row?.s ?? 0);
}

export interface LinkPreview {
  canCreate: boolean;
  reason?: string;
  confirmedTotal: number | null;
  amountPaid: number;
  balance: number;
  openLinks: number;
  suggested: number;
  currency: string;
}

/** What the "Create payment link" form should show for a booking (no side effects). */
export async function previewPaymentLink(bookingId: number): Promise<LinkPreview> {
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId)).limit(1);
  if (!b) return { canCreate: false, reason: "Booking not found.", confirmedTotal: null, amountPaid: 0, balance: 0, openLinks: 0, suggested: 0, currency: "USD" };
  const settings = await getSettings();
  const total = b.confirmedTotal === null ? null : Number(b.confirmedTotal);
  const paid = Number(b.amountPaid);
  const open = (await openLinksCents(db, b.id)) / 100;
  const balance = total === null ? 0 : Math.max(0, total - paid);
  const base = { confirmedTotal: total, amountPaid: paid, balance, openLinks: open, currency: b.currency };
  if (total === null || total <= 0)
    return { ...base, canCreate: false, suggested: 0, reason: "Confirm the final price first — website estimates are never a final quotation." };
  if (![...LINKABLE_STATUSES, ...PRE_PAYMENT_STATUSES].includes(b.status))
    return { ...base, canCreate: false, suggested: 0, reason: `Payment links can't be created while the booking is “${b.status.replace(/_/g, " ")}”.` };
  const suggested = suggestedLinkAmount({ confirmedTotal: total, amountPaid: paid, depositPercent: settings.depositPercent, openLinksTotal: open });
  if (suggested <= 0)
    return {
      ...base,
      canCreate: false,
      suggested: 0,
      reason: open > 0 ? "Open payment links already cover the balance. Cancel one to create a new link." : "Nothing left to pay on this booking.",
    };
  return { ...base, canCreate: true, suggested };
}

export interface CreateLinkInput {
  bookingId: number;
  amount?: number | null;
  expiresInDays?: number;
  note?: string | null;
  userId: number | null;
  baseUrl: string;
}

export interface CreatedLink {
  paymentId: number;
  orderId: string;
  publicToken: string;
  payUrl: string;
  amount: number;
  currency: string;
  expiresAt: string;
}

/**
 * Create a payment link: validate the booking and insert the payment as `pending`. No PayGrid call
 * happens here — PayGrid checkout URLs expire after ~30 minutes, so the PayGrid payment is created
 * just-in-time when the customer clicks Pay on /pay/<token> (see startCheckout).
 */
export async function createPaymentLinkCore(input: CreateLinkInput): Promise<CreatedLink> {
  const { provider } = getActiveGateway(); // refuse early when no gateway is configured (production without credentials)
  const settings = await getSettings();
  const ip = await requestIp();
  const days = Math.min(30, Math.max(1, Math.round(input.expiresInDays ?? 7)));

  const created = await db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    if (!b) throw new PaymentError("Booking not found.");
    if (b.confirmedTotal === null || Number(b.confirmedTotal) <= 0)
      throw new PaymentError("Confirm the final price (confirmed total) before requesting payment. Website estimates are never a final quotation.");
    if (![...LINKABLE_STATUSES, ...PRE_PAYMENT_STATUSES].includes(b.status))
      throw new PaymentError(`Payment links can't be created while the booking is “${b.status.replace(/_/g, " ")}”.`);

    const totalC = toCents(b.confirmedTotal);
    const paidC = toCents(b.amountPaid);
    const openC = await openLinksCents(tx, b.id);
    const payableC = totalC - paidC - openC;
    const amount =
      input.amount ??
      suggestedLinkAmount({ confirmedTotal: totalC / 100, amountPaid: paidC / 100, depositPercent: settings.depositPercent, openLinksTotal: openC / 100 });
    if (!Number.isFinite(amount) || amount <= 0) throw new PaymentError("Nothing left to pay on this booking.");
    if (!Number.isInteger(amount)) throw new PaymentError("Online payment amounts must be whole numbers (no cents).");
    const amountC = amount * 100;
    if (amountC > totalC - paidC) throw new PaymentError(`Amount is more than the balance due (${formatMoney((totalC - paidC) / 100, b.currency)}).`);
    if (amountC > payableC)
      throw new PaymentError(
        `Open payment links already total ${formatMoney(openC / 100, b.currency)}; at most ${formatMoney(Math.max(0, payableC) / 100, b.currency)} can be requested. Cancel an open link first.`,
      );

    if (PRE_PAYMENT_STATUSES.includes(b.status)) {
      await tx.update(bookings).set({ status: "awaiting_payment" }).where(eq(bookings.id, b.id));
      await tx.insert(bookingEvents).values({
        bookingId: b.id,
        userId: input.userId,
        type: "status_change",
        fromStatus: b.status,
        toStatus: "awaiting_payment",
        message: "Payment requested (payment link created).",
      });
    }

    const orderId = newOrderId(b.id);
    const token = newPublicToken();
    const expiresAt = new Date(Date.now() + days * 86400_000);
    const [p] = await tx
      .insert(payments)
      .values({
        bookingId: b.id,
        provider,
        amount: centsToString(amountC),
        currency: b.currency,
        status: "pending",
        providerOrderId: orderId,
        publicToken: token,
        expiresAt,
        notes: input.note || null,
        createdBy: input.userId,
        rawPayload: { link: { created_at: new Date().toISOString(), expires_in_days: days }, attempts: [] },
      })
      .returning();
    await tx.insert(bookingEvents).values({
      bookingId: b.id,
      userId: input.userId,
      type: "payment_link",
      message: `Payment link created for ${formatMoney(amount, b.currency)} (${orderId}, valid ${days} day${days === 1 ? "" : "s"}).`,
    });
    await txAudit(tx, input.userId, "payment.link_created", "payment", p.id, { bookingId: b.id, amount, currency: b.currency, orderId, expiresAt }, ip);
    return p;
  });

  return {
    paymentId: created.id,
    orderId: created.providerOrderId!,
    publicToken: created.publicToken!,
    payUrl: `${input.baseUrl}/pay/${created.publicToken}`,
    amount: Number(created.amount),
    currency: created.currency,
    expiresAt: created.expiresAt!.toISOString(),
  };
}

export interface StartCheckoutInput {
  token: string;
  method: CheckoutMethod;
  billing: BillingDetails;
  baseUrl: string;
}

export type StartCheckoutResult =
  | { ok: true; method: CheckoutMethod; redirectTo: string; attempt: number }
  | { ok: false; error: string };

/**
 * Customer clicked Pay: create (or reuse) a PayGrid payment for this link. Holds the payment row
 * lock while talking to PayGrid so double clicks can't create two attempts; the idempotency key is
 * derived from the row + attempt number, so a retry after a timeout replays the same PayGrid payment.
 */
export async function startCheckoutCore(input: StartCheckoutInput): Promise<StartCheckoutResult> {
  const active = getActiveGateway();
  const ip = await requestIp();
  return db.transaction(async (tx): Promise<StartCheckoutResult> => {
    const [p] = await tx.select().from(payments).where(eq(payments.publicToken, input.token)).for("update");
    if (!p || !isOnlineProvider(p.provider) || !p.providerOrderId) return { ok: false, error: "Payment link not found." };
    if (p.appliedAt || p.status === "completed") return { ok: false, error: "This payment has already been received. Thank you!" };
    if (p.status !== "pending") return { ok: false, error: "This payment link is no longer active. Please contact us for a new link." };
    if (isExpired(p)) return { ok: false, error: "This payment link has expired. Please contact us for a new link." };
    const attempts = attemptsOf(p);
    // A link nobody has paid on yet moves to the current provider; otherwise its own provider finishes it.
    const provider = attempts.some((a) => a.provider_payment_id) ? p.provider : active.provider;
    const gateway = provider === active.provider ? active.gateway : getGatewayFor(provider);
    if (!!gateway.hostedMethods !== (input.method === "online")) return { ok: false, error: "This page is out of date. Please reload it and try again." };
    if (input.method === "mobile") {
      if (p.currency !== "TZS") return { ok: false, error: "Mobile money is only available for payments in TZS. Please pay by card." };
      if (Number(p.amount) < 500) return { ok: false, error: "Mobile money payments must be at least TZS 500." };
      if (!/^255[67]\d{8}$/.test(input.billing.phone)) return { ok: false, error: "Enter a Tanzanian mobile number (e.g. 0712 345 678)." };
    }

    const last = attempts[attempts.length - 1];
    const returnUrl = `${input.baseUrl}/pay/return?token=${encodeURIComponent(input.token)}`;
    // Reuse a fresh pending card checkout instead of creating another PayGrid payment.
    if (
      input.method !== "mobile" &&
      last?.method === input.method &&
      last.state === "pending" &&
      last.checkout_url &&
      Date.now() - Date.parse(last.created_at) < ATTEMPT_REUSE_MS
    ) {
      return { ok: true, method: input.method, redirectTo: last.checkout_url, attempt: last.n };
    }

    // A previous create that may have reached PayGrid (timeout/5xx) is retried with the same key.
    const retrySame = last && last.state === "creating" && last.method === input.method && last.phone === input.billing.phone;
    const n = retrySame ? last.n : attempts.length + 1;
    const att: Attempt = retrySame
      ? last
      : {
          n,
          reference: `${p.providerOrderId}-${n}`,
          idempotency_key: idempotencyKeyFor(p, n),
          method: input.method,
          provider_payment_id: null,
          state: "creating",
          checkout_url: null,
          phone: input.billing.phone,
          country: input.billing.country ?? null,
          created_at: new Date().toISOString(),
          last_checked_at: null,
        };
    if (!retrySame) attempts.push(att);

    const [b] = await tx.select().from(bookings).where(eq(bookings.id, p.bookingId)).limit(1);
    const res = await gateway
      .createCheckout({
        method: input.method,
        reference: att.reference,
        idempotencyKey: att.idempotency_key,
        amount: Number(p.amount),
        currency: p.currency,
        customer: input.billing,
        returnUrl,
        cancelUrl: `${input.baseUrl}/pay/cancel?token=${encodeURIComponent(input.token)}`,
        webhookUrl: webhookUrl(input.baseUrl, provider),
        metadata: { booking_ref: b?.reference ?? "", link: p.providerOrderId, attempt: n },
      })
      .catch((e: unknown) => ({ ok: false as const, error: "The payment service is temporarily unavailable. Please try again in a few minutes.", code: e instanceof Error ? e.message : "error", retryable: true, raw: null }));

    const raw = rawObj(p);
    if (!res.ok) {
      att.state = res.retryable ? "creating" : "create_failed";
      att.error = res.code ?? res.error;
      raw.attempts = attempts;
      raw.last_checkout_error = { at: new Date().toISOString(), attempt: n, code: res.code ?? null, raw: res.raw ?? null };
      await tx.update(payments).set({ rawPayload: raw }).where(eq(payments.id, p.id));
      await txAudit(tx, null, "payment.checkout_failed", "payment", p.id, { attempt: att.reference, code: res.code ?? null }, ip);
      return { ok: false, error: res.error };
    }
    att.provider_payment_id = res.providerPaymentId;
    att.checkout_url = res.checkoutUrl;
    att.state = res.state === "unknown" ? "pending" : res.state;
    att.error = null;
    raw.attempts = attempts;
    delete raw.last_checkout_error;
    await tx
      .update(payments)
      .set({ provider, providerTransId: res.providerPaymentId, paymentGatewayUrl: res.checkoutUrl ?? p.paymentGatewayUrl, channel: input.method, rawPayload: raw })
      .where(eq(payments.id, p.id));
    await tx.insert(bookingEvents).values({
      bookingId: p.bookingId,
      type: "payment",
      message: `Customer started ${input.method === "card" ? "card" : input.method === "mobile" ? "mobile money" : providerName(provider)} payment ${att.reference} (${formatMoney(p.amount, p.currency)}).`,
    });
    await txAudit(tx, null, "payment.checkout_started", "payment", p.id, { attempt: att.reference, method: input.method, providerPaymentId: res.providerPaymentId }, ip);
    if (input.method !== "mobile" && res.checkoutUrl) return { ok: true, method: input.method, redirectTo: res.checkoutUrl, attempt: n };
    return { ok: true, method: input.method, redirectTo: returnUrl, attempt: n };
  });
}

/** Load the public view of a link by token (no secrets). */
export async function getLinkByToken(token: string) {
  const [p] = await db.select().from(payments).where(eq(payments.publicToken, token)).limit(1);
  if (!p) return null;
  const [b] = await db.select().from(bookings).where(eq(bookings.id, p.bookingId)).limit(1);
  const [c] = b ? await db.select().from(customers).where(eq(customers.id, b.customerId)).limit(1) : [];
  return { payment: p, booking: b ?? null, customer: c ?? null };
}

/** Staff cancel a link. PayGrid has no cancel API: we expire our link locally after re-checking. */
export async function cancelPaymentLinkCore(paymentId: number, userId: number | null): Promise<string> {
  const [p] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!p) throw new PaymentError("Payment not found.");
  if (!isOnlineProvider(p.provider) || !p.providerOrderId) throw new PaymentError("Only online payment links can be cancelled.");
  if (p.status !== "pending") throw new PaymentError(`This link is already ${p.status}.`);

  const before = await reconcilePayment(p.id, "admin_cancel", { userId, force: true });
  if (before === "applied" || before === "already_applied") return "The customer has already paid this link — the payment was recorded instead of cancelling.";
  const done = await markClosed(p.id, "cancelled", "cancelled by staff", userId);
  let live = false;
  for (const a of done ? attemptsOf(p) : []) {
    if (!a.provider_payment_id || a.state !== "pending") continue;
    if (await cancelAtProvider(getGatewayFor(p.provider), a.provider_payment_id)) await saveAttemptState(p.id, a.provider_payment_id, "cancelled");
    else live = true;
  }
  if (!done) return "Link status changed meanwhile; nothing cancelled.";
  return live
    ? `Payment link cancelled. A checkout the customer already opened could still be open at ${providerName(p.provider)}; if it is still paid, the money is recorded automatically and you'll be notified.`
    : "Payment link cancelled.";
}

// =====================================================================================
// Manual payments and refunds (recorded by staff)
// =====================================================================================

export interface ManualPaymentInput {
  bookingId: number;
  provider: "cash" | "bank" | "mobile_money" | "other";
  amount: number;
  reference: string | null;
  paidOn: string; // YYYY-MM-DD
  notes: string | null;
  userId: number;
}

export async function recordManualPaymentCore(input: ManualPaymentInput) {
  const ip = await requestIp();
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    if (!b) throw new PaymentError("Booking not found.");
    if (b.confirmedTotal === null) throw new PaymentError("Confirm the final price (confirmed total) before recording payments.");
    if (["cancelled", "refunded"].includes(b.status)) throw new PaymentError(`Booking is ${b.status}; payments can't be recorded.`);
    const amountC = toCents(input.amount);
    const balanceC = toCents(b.confirmedTotal) - toCents(b.amountPaid);
    if (!(amountC > 0)) throw new PaymentError("Amount must be greater than zero.");
    if (amountC > balanceC) throw new PaymentError(`Amount is more than the balance due (${formatMoney(balanceC / 100, b.currency)}).`);

    const now = new Date();
    const paidAt = new Date(`${input.paidOn}T12:00:00+03:00`);
    const [p] = await tx
      .insert(payments)
      .values({
        bookingId: b.id,
        provider: input.provider,
        amount: centsToString(amountC),
        currency: b.currency,
        status: "completed",
        reference: input.reference,
        notes: input.notes,
        rawPayload: { manual: { paid_on: input.paidOn, recorded_by: input.userId, recorded_at: now.toISOString() } },
        verifiedAt: paidAt,
        appliedAt: now,
        createdBy: input.userId,
      })
      .returning();
    const res = await addToBooking(
      tx,
      b.id,
      amountC,
      `Manual ${input.provider.replace("_", " ")} payment recorded: ${formatMoney(amountC / 100, b.currency)}${input.reference ? ` (ref ${input.reference})` : ""}, paid ${input.paidOn}.`,
      input.userId,
    );
    await txAudit(
      tx,
      input.userId,
      "payment.manual_recorded",
      "payment",
      p.id,
      { bookingId: b.id, provider: input.provider, amount: p.amount, reference: input.reference, paidOn: input.paidOn, status: [res.from, res.to] },
      ip,
    );
    await tx.insert(notifications).values({
      type: "payment",
      title: `Manual payment recorded: ${formatMoney(p.amount, p.currency)}`,
      body: `Booking ${b.reference} — ${input.provider.replace("_", " ")}.`,
      link: `/admin/bookings/${b.id}`,
    });
    return { paymentId: p.id, bookingStatus: res.to };
  });
}

export interface RefundInput {
  paymentId: number;
  amount: number;
  reference: string | null;
  refundedOn: string;
  reason: string;
  userId: number;
}

/** Refunds recorded against a payment (rows with raw_payload.refund_of = id). */
export async function refundsFor(paymentId: number) {
  return db
    .select()
    .from(payments)
    .where(and(eq(payments.status, "refunded"), sql`${payments.rawPayload}->>'refund_of' = ${String(paymentId)}`))
    .orderBy(payments.createdAt);
}

/** Record a refund (bookkeeping only — no gateway refund call). */
export async function markRefundCore(input: RefundInput) {
  const ip = await requestIp();
  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, input.paymentId)).for("update");
    if (!p) throw new PaymentError("Payment not found.");
    if (p.status !== "completed" || !p.appliedAt) throw new PaymentError("Only completed payments can be refunded.");
    const [{ s }] = await tx
      .select({ s: sql<string>`coalesce(sum(${payments.amount}), 0)` })
      .from(payments)
      .where(and(eq(payments.status, "refunded"), sql`${payments.rawPayload}->>'refund_of' = ${String(p.id)}`));
    const remainingC = toCents(p.amount) - toCents(s);
    const amountC = toCents(input.amount);
    if (!(amountC > 0)) throw new PaymentError("Refund amount must be greater than zero.");
    if (amountC > remainingC) throw new PaymentError(`At most ${formatMoney(remainingC / 100, p.currency)} of this payment can still be refunded.`);

    const [b] = await tx.select().from(bookings).where(eq(bookings.id, p.bookingId)).for("update");
    const now = new Date();
    const [r] = await tx
      .insert(payments)
      .values({
        bookingId: p.bookingId,
        provider: p.provider,
        amount: centsToString(amountC),
        currency: p.currency,
        status: "refunded",
        reference: input.reference,
        notes: input.reason,
        rawPayload: { refund_of: String(p.id), refunded_on: input.refundedOn, recorded_by: input.userId },
        verifiedAt: new Date(`${input.refundedOn}T12:00:00+03:00`),
        appliedAt: now,
        createdBy: input.userId,
      })
      .returning();
    const newPaidC = toCents(b.amountPaid) - amountC;
    const to = statusAfterRefund(b.status, Number(b.confirmedTotal ?? 0), newPaidC / 100);
    await tx.update(bookings).set({ amountPaid: centsToString(newPaidC), status: to }).where(eq(bookings.id, b.id));
    await tx.insert(bookingEvents).values({
      bookingId: b.id,
      userId: input.userId,
      type: "payment",
      fromStatus: to !== b.status ? b.status : null,
      toStatus: to !== b.status ? to : null,
      message: `Refund recorded: ${formatMoney(amountC / 100, p.currency)} of payment #${p.id}. Reason: ${input.reason}`,
    });
    await txAudit(
      tx,
      input.userId,
      "payment.refund_recorded",
      "payment",
      r.id,
      { refundOf: p.id, amount: r.amount, reason: input.reason, booking: { amountPaid: [b.amountPaid, centsToString(newPaidC)], status: [b.status, to] } },
      ip,
    );
    await tx.insert(notifications).values({
      type: "payment",
      title: `Refund recorded: ${formatMoney(r.amount, r.currency)}`,
      body: `Booking ${b.reference}${to === "refunded" ? " — fully refunded" : ""}.`,
      link: `/admin/payments/${p.id}`,
    });
    return { refundId: r.id, bookingStatus: to };
  });
}

export type PublicStatus = "pending" | "completed" | "failed" | "cancelled" | "expired" | "closed" | "none";

/**
 * Status for the public poll endpoint / return page (from OUR database only):
 * completed = verified & applied; failed/cancelled/expired = latest attempt ended (customer can retry);
 * closed = the link itself is no longer payable; none = no attempt started yet.
 */
export function publicStatus(p: Pick<Payment, "status" | "expiresAt" | "appliedAt" | "rawPayload">): PublicStatus {
  if (p.appliedAt && p.status === "completed") return "completed";
  if (p.status !== "pending") return "closed";
  const last = latestAttempt(p);
  if (!last) return isExpired(p) ? "closed" : "none";
  switch (last.state) {
    case "completed":
      return "pending"; // provider says paid but not applied yet (e.g. mismatch under review)
    case "failed":
    case "create_failed":
      return isExpired(p) ? "closed" : "failed";
    case "cancelled":
      return isExpired(p) ? "closed" : "cancelled";
    case "expired":
      return isExpired(p) ? "closed" : "expired";
    default:
      return "pending";
  }
}

/** True while an online link can still be paid (pending and not past our expiry). */
export function isLinkOpen(p: Pick<Payment, "status" | "expiresAt" | "publicToken">): boolean {
  return p.status === "pending" && !!p.publicToken && !isExpired(p);
}
