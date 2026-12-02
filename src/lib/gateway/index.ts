import "server-only";
import { headers } from "next/headers";
import { simulatorGateway } from "./simulator";
import { paygridConfigured, paygridGateway } from "./paygrid";
import { GatewayNotConfiguredError, type PaymentGateway } from "./types";

export * from "./types";

/** Value written to `payments.provider` for online payments. */
export const GATEWAY_DB_PROVIDER = "paygrid" as const;

export type GatewayMode =
  | { mode: "live"; gateway: PaymentGateway }
  | { mode: "test"; gateway: PaymentGateway }
  | { mode: "unconfigured"; reason: string };

/**
 * PayGrid when PAYGRID_API_KEY is set; otherwise the local simulator outside production.
 * In production without credentials online payments are refused with a clear error, unless
 * PAYMENTS_TEST_MODE=1 is set explicitly (client review deployments): then the simulator runs
 * and every pay page shows the TEST MODE banner. Never set it on the live site.
 */
export function resolveGateway(): GatewayMode {
  if (paygridConfigured()) return { mode: "live", gateway: paygridGateway };
  if (process.env.NODE_ENV !== "production" || process.env.PAYMENTS_TEST_MODE === "1")
    return { mode: "test", gateway: simulatorGateway };
  return { mode: "unconfigured", reason: "PAYGRID_API_KEY is not set." };
}

/** The active gateway. Throws GatewayNotConfiguredError in production without credentials. */
export function getGateway(): PaymentGateway {
  const r = resolveGateway();
  if (r.mode === "unconfigured") {
    console.error(`[payments] ${r.reason}`);
    throw new GatewayNotConfiguredError();
  }
  return r.gateway;
}

export function isTestMode(): boolean {
  return resolveGateway().mode === "test";
}

export function gatewayLabel(): string {
  const r = resolveGateway();
  return r.mode === "unconfigured" ? "Not configured" : r.gateway.label;
}

/**
 * Absolute base URL of this site for links sent to customers and to the gateway.
 * Production: APP_URL / NEXT_PUBLIC_SITE_URL (never trust the Host header there).
 * Development: the request's host, so it works on any port.
 */
export async function getBaseUrl(): Promise<string> {
  const configured = (process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") {
    if (!configured) throw new Error("APP_URL (or NEXT_PUBLIC_SITE_URL) must be set in production.");
    return configured;
  }
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    if (host) return `${h.get("x-forwarded-proto") || "http"}://${host}`;
  } catch {
    // outside a request (scripts)
  }
  return configured || "http://localhost:3000";
}

export function webhookUrl(baseUrl: string): string {
  return new URL("/api/payments/paygrid/webhook", baseUrl).toString();
}
