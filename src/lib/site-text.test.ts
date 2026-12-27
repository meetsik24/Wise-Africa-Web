import { describe, expect, it } from "vitest";
import { SITE_TEXT_DEFAULTS, fillText, mergeSiteText, siteTextOverrides } from "./site-text";

describe("site text", () => {
  it("falls back to defaults for blanks, unknown keys and bad data", () => {
    expect(mergeSiteText(null)).toEqual(SITE_TEXT_DEFAULTS);
    const t = mergeSiteText({ "home.how.title": " ", "about.request.title": "Ask us", nope: "x", "home.cta.title": 5 });
    expect(t["about.request.title"]).toBe("Ask us");
    expect(t["home.how.title"]).toBe(SITE_TEXT_DEFAULTS["home.how.title"]);
    expect(t).not.toHaveProperty("nope");
  });

  it("stores only changed values and normalises line endings", () => {
    const form: Record<string, string> = { ...SITE_TEXT_DEFAULTS };
    form["about.request.items"] = form["about.request.items"].replace(/\n/g, "\r\n");
    form["home.cta.title"] = "Need help?";
    form["home.cta.text"] = "";
    expect(siteTextOverrides((k) => form[k])).toEqual({ "home.cta.title": "Need help?" });
  });

  it("fills known placeholders only", () => {
    expect(fillText("A {deposit}% deposit {x}", { deposit: 30 })).toBe("A 30% deposit {x}");
  });
});
