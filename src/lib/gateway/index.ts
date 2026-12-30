import "server-only";
import { headers } from "next/headers";
import { simulatorGateway } from "./simulator";
import { paygridConfigured, paygridGateway } from "./paygrid";
import { pesapalConfigured, pesapalGateway, pesapalSandbox } from "./pesapal";
import type { OnlineProvider } from "./providers";
import { GatewayNotConfiguredError, type PaymentGateway } from "./types";

export * from "./types";
export * from "./providers";

export type GatewayMode =
  | { mode: "live"; provider: OnlineProvider; gateway: PaymentGateway }
  | { mode: "test"; provider: OnlineProvider; gateway: PaymentGateway }
  | { mode: "unconfigured"; reason: string };

/** Test payments must never count as real ones on the live site unless this is switched on explicitly. */
function testAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.PAYMENTS_TEST_MODE === "1";
}

function resolveProvider(provider: OnlineProvider): GatewayMode {
  if (provider === "pesapal") {
    if (!pesapalConfigured()) return { mode: "unconfigured", reason: "PESAPAL_CONSUMER_KEY / PESAPAL_CONSUMER_SECRET are not set." };
    if (!pesapalSandbox()) return { mode: "live", provider, gateway: pesapalGateway };
    if (testAllowed()) return { mode: "test", provider, gateway: pesapalGateway };
    return { mode: "unconfigured", reason: "Pesapal is in sandbox mode. Set PESAPAL_ENV=live with live keys." };
  }
  if (paygridConfigured()) return { mode: "live", provider, gateway: paygridGateway };
  // Never simulate payments next to a live provider, even if PAYMENTS_TEST_MODE was left on.
  const pesapalLive = pesapalConfigured() && !pesapalSandbox();
  if (testAllowed() && !pesapalLive) return { mode: "test", provider, gateway: simulatorGateway };
  return { mode: "unconfigured", reason: "No online payment provider is configured." };
}

/**
 * The provider used for new payments: Pesapal when its keys are set, then PayGrid, otherwise the
 * local simulator outside production. PAYMENTS_TEST_MODE=1 also allows the Pesapal sandbox and the
 * simulator in production (client review); every pay page then shows the TEST MODE banner.
 */
export function resolveGateway(): GatewayMode {
  return resolveProvider(pesapalConfigured() ? "pesapal" : "paygrid");
}

function orThrow(r: GatewayMode) {
  if (r.mode === "unconfigured") {
    console.error(`[payments] ${r.reason}`);
    throw new GatewayNotConfiguredError();
  }
  return r;
}

/** Provider + gateway for new payments. Throws GatewayNotConfiguredError in production without credentials. */
export function getActiveGateway() {
  return orThrow(resolveGateway());
}

/** The gateway that handled an existing payment. */
export function getGatewayFor(provider: OnlineProvider): PaymentGateway {
  return orThrow(resolveProvider(provider)).gateway;
}

export function isTestMode(): boolean {
  return resolveGateway().mode === "test";
}

/** The local simulated checkout pages are only available while the simulator is the PayGrid stand-in. */
export function isSimulatorActive(): boolean {
  const r = resolveProvider("paygrid");
  return r.mode === "test";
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

export function webhookUrl(baseUrl: string, provider: OnlineProvider): string {
  return new URL(provider === "pesapal" ? "/api/payments/pesapal/ipn" : "/api/payments/paygrid/webhook", baseUrl).toString();
}
