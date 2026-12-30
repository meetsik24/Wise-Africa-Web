import { afterEach, describe, expect, it, vi } from "vitest";
import { runAction } from "./action-result";
import { UserError } from "./errors";
import { visibleNotificationTypes } from "./permissions";

afterEach(() => vi.restoreAllMocks());

describe("runAction", () => {
  it("shows messages written for people", async () => {
    expect(await runAction(async () => { throw new UserError("Booking not found."); })).toEqual({ ok: false, error: "Booking not found." });
  });
  it("hides unexpected errors and keeps personal data out of the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const dbError = Object.assign(new Error("Failed query: insert ... params: jane@example.com"), { query: "insert into customers", params: ["jane@example.com"], cause: { code: "23505" } });
    const r = await runAction(async () => { throw dbError; });
    expect(r).toMatchObject({ ok: false, error: "Something went wrong. Please try again." });
    expect(JSON.stringify(log.mock.calls)).not.toContain("jane@example.com");
    expect(JSON.stringify(log.mock.calls)).toContain("23505");
  });
});

describe("visibleNotificationTypes", () => {
  it("follows the page each notification belongs to", () => {
    expect(visibleNotificationTypes("accountant")).not.toContain("contact");
    expect(visibleNotificationTypes("operations")).not.toContain("payment");
    expect(visibleNotificationTypes("super_admin")).toEqual(["system", "booking", "payment", "contact"]);
  });
});
