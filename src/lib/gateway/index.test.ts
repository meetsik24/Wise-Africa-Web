import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("./simulator", () => ({ simulatorGateway: { name: "simulator", label: "Simulator", testMode: true } }));
vi.mock("./paygrid", () => ({ paygridConfigured: () => false, paygridGateway: { name: "paygrid" } }));

import { getGatewayFor, isSimulatorActive, resolveGateway } from "./index";

function env(production: boolean, testMode: string, pesapal: "none" | "sandbox" | "live") {
  vi.stubEnv("NODE_ENV", production ? "production" : "development");
  vi.stubEnv("PAYMENTS_TEST_MODE", testMode);
  vi.stubEnv("PESAPAL_CONSUMER_KEY", pesapal === "none" ? "" : "k");
  vi.stubEnv("PESAPAL_CONSUMER_SECRET", pesapal === "none" ? "" : "s");
  vi.stubEnv("PESAPAL_ENV", pesapal === "live" ? "live" : "sandbox");
}
afterEach(() => vi.unstubAllEnvs());

describe("which payment provider is used", () => {
  it("never simulates payments while Pesapal is live, even with test mode left on", () => {
    for (const production of [true, false]) {
      env(production, "1", "live");
      expect(resolveGateway().mode).toBe("live");
      expect(isSimulatorActive()).toBe(false);
      expect(() => getGatewayFor("paygrid")).toThrow();
    }
  });
  it("refuses the sandbox and the simulator in production without test mode", () => {
    env(true, "", "sandbox");
    expect(resolveGateway().mode).toBe("unconfigured");
    expect(isSimulatorActive()).toBe(false);
    env(true, "", "none");
    expect(resolveGateway().mode).toBe("unconfigured");
  });
  it("uses the simulator locally without keys", () => {
    env(false, "", "none");
    expect(resolveGateway().mode).toBe("test");
    expect(isSimulatorActive()).toBe(true);
  });
});
