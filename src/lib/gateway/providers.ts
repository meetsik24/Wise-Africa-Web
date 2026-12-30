// Pure and client-safe: names of the online payment providers (values of `payments.provider`).
export const ONLINE_PROVIDERS = ["pesapal", "paygrid"] as const;
export type OnlineProvider = (typeof ONLINE_PROVIDERS)[number];

export function isOnlineProvider(p: string): p is OnlineProvider {
  return (ONLINE_PROVIDERS as readonly string[]).includes(p);
}

export function providerName(p: string): string {
  return p === "pesapal" ? "Pesapal" : p === "paygrid" ? "PayGrid" : "the payment provider";
}
