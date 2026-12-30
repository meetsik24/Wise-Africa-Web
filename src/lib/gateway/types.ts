/**
 * Provider-agnostic payment gateway contract (implemented by PayGrid and by the local simulator).
 *
 * Security model: a webhook is only a *trigger*. Even after its signature verifies we re-query the
 * provider server-to-server (`getStatus`) and only apply a payment when the provider says it is
 * completed AND amount/currency match what we asked for.
 */

/** Normalised state of one provider payment (one "attempt"). */
export type GatewayPaymentState =
  | "pending" // created / waiting for the customer / processing
  | "completed" // money received
  | "failed" // declined / rejected
  | "cancelled" // cancelled before completion
  | "expired" // not completed in time (PayGrid ~30 min)
  | "unknown"; // unexpected answer: change nothing, re-query later

export const TERMINAL_STATES: ReadonlySet<GatewayPaymentState> = new Set(["completed", "failed", "cancelled", "expired"]);

/** "online" = the customer chooses card or mobile money on the provider's own page. */
export type CheckoutMethod = "card" | "mobile" | "online";

export interface BillingDetails {
  firstname: string;
  lastname: string;
  email: string;
  phone: string; // digits, international (e.g. 255712345678 / 447700900123)
  address?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string; // ISO-3166 alpha-2
}

export interface CheckoutInput {
  method: CheckoutMethod;
  /** Unique per attempt (PayGrid: unique among live payments). */
  reference: string;
  /** Same key on retries of the same attempt; new key for a new attempt. */
  idempotencyKey: string;
  /** Major units (e.g. 60 = USD 60). */
  amount: number;
  currency: string;
  customer: BillingDetails;
  returnUrl: string;
  cancelUrl: string;
  webhookUrl: string;
  metadata?: Record<string, string | number>;
}

export type CheckoutResult =
  | {
      ok: true;
      /** Provider payment id (PayGrid UUID). */
      providerPaymentId: string;
      /** Hosted page for card payments; null for mobile push. */
      checkoutUrl: string | null;
      state: GatewayPaymentState;
      raw: unknown;
    }
  | {
      ok: false;
      /** Safe to show to the customer. */
      error: string;
      code?: string;
      /** The provider may have created the payment (timeout/5xx): retry with the same idempotency key. */
      retryable: boolean;
      raw?: unknown;
    };

export type StatusResult =
  | {
      ok: true;
      providerPaymentId: string;
      state: GatewayPaymentState;
      /** The money was taken and later returned (chargeback / reversal). */
      reversed?: boolean;
      /** Provider-reported amount in major units. */
      amount: number | null;
      currency: string | null;
      reference: string | null;
      providerReference: string | null;
      channel: string | null;
      raw: unknown;
    }
  | { ok: false; error: string; notFound?: boolean; rateLimited?: boolean; raw?: unknown };

export interface IncomingWebhook {
  rawBody: string;
  headers: Headers;
}

export type ParsedWebhook =
  | { valid: false; reason: string }
  | {
      valid: true;
      eventId: string | null;
      event: string;
      isTest: boolean;
      providerPaymentId: string | null;
      reference: string | null;
      /** Reported status (logged only — never trusted). */
      reportedStatus: string | null;
      payload: Record<string, unknown>;
    };

export interface PaymentGateway {
  /** Machine name for logs (`webhook_events.provider`). */
  readonly name: string;
  readonly label: string;
  /** True for the local simulator (UI shows a TEST MODE banner). */
  readonly testMode: boolean;
  /** True when one hosted page offers every payment method (no card / mobile choice on our side). */
  readonly hostedMethods?: boolean;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  /** Server-to-server status query. `refresh` asks the provider for a live upstream check (use sparingly). */
  getStatus(providerPaymentId: string, opts?: { refresh?: boolean }): Promise<StatusResult>;
  /** Stop an unpaid order from being paid later. Providers without this let checkouts expire by themselves. */
  cancel?(providerPaymentId: string): Promise<boolean>;
  /** Verify signature + parse. Must be given the RAW body. */
  parseWebhook(req: IncomingWebhook): Promise<ParsedWebhook>;
}

export class GatewayNotConfiguredError extends Error {
  constructor(message = "Online payments are not configured yet. Please contact WiseAfrica to pay.") {
    super(message);
    this.name = "GatewayNotConfiguredError";
  }
}
