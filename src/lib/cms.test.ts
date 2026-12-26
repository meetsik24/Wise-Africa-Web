import { describe, expect, it } from "vitest";
import {
  contentPageSchema,
  contentPublicPath,
  linesToArray,
  normalizePath,
  parseGoogleVerificationToken,
  redirectSchema,
  resolveMetaTitle,
  seoSettingsSchema,
  serviceSchema,
} from "./cms";
import { can } from "./permissions";

describe("CMS path helpers & redirects", () => {
  it("normalizes redirect paths consistently", () => {
    expect(normalizePath("Tours/Old-Slug/")).toBe("/tours/old-slug");
    expect(normalizePath("https://www.wiseafricatravel.com/Safaris/Mikumi/?ref=1")).toBe("/safaris/mikumi");
    expect(normalizePath("///blog//my-post/")).toBe("/blog/my-post");
  });

  it("computes public paths per content kind", () => {
    expect(contentPublicPath("blog", "best-time")).toBe("/blog/best-time");
    expect(contentPublicPath("destination", "serengeti")).toBe("/destinations/serengeti");
    expect(contentPublicPath("landing", "zanzibar-honeymoon")).toBe("/zanzibar-honeymoon");
    expect(contentPublicPath("site_page", "home")).toBe("/");
    expect(contentPublicPath("site_page", "services")).toBe("/services");
  });

  it("rejects reserved slugs on landing pages", () => {
    const res = contentPageSchema.safeParse({
      kind: "landing",
      title: "Services",
      slug: "services",
      status: "published",
    });
    expect(res.success).toBe(false);
  });

  it("validates redirect rules and blocks self-loops or admin paths", () => {
    expect(
      redirectSchema.safeParse({ fromPath: "/tours/old", toPath: "/tours/new", statusCode: 301, active: true }).success,
    ).toBe(true);
    expect(
      redirectSchema.safeParse({ fromPath: "/tours/same", toPath: "/tours/same", statusCode: 301, active: true }).success,
    ).toBe(false);
    expect(
      redirectSchema.safeParse({ fromPath: "/admin/login", toPath: "/", statusCode: 301, active: true }).success,
    ).toBe(false);
  });
});

describe("Services & Google Search Console verification schemas", () => {
  it("validates Transfer and Car Hire services with vehicle options", () => {
    const parsed = serviceSchema.parse({
      name: "Car Hire",
      slug: "car-hire",
      priceAmount: "55",
      currency: "USD",
      priceUnit: "per day",
      vehicleOptionsText: "Toyota Alphard\nToyota Noah\nVolkswagen",
      status: "published",
      featured: true,
    });
    expect(parsed.priceAmount).toBe("55.00");
    expect(linesToArray(parsed.vehicleOptionsText)).toEqual(["Toyota Alphard", "Toyota Noah", "Volkswagen"]);
  });

  it("extracts Google verification token from raw token or full meta tag", () => {
    expect(parseGoogleVerificationToken("abc_123-XYZ.9")).toBe("abc_123-XYZ.9");
    expect(
      parseGoogleVerificationToken('<meta name="google-site-verification" content="abc_123-XYZ.9" />'),
    ).toBe("abc_123-XYZ.9");
    expect(parseGoogleVerificationToken("invalid <script>")).toBeNull();
    expect(seoSettingsSchema.parse({ googleSiteVerification: "" }).googleSiteVerification).toBeNull();
  });

  it("prevents doubled WiseAfrica suffix in meta titles", () => {
    expect(resolveMetaTitle("Zanzibar Car Hire (USD 55) | WiseAfrica", "Car Hire")).toEqual({
      absolute: "Zanzibar Car Hire (USD 55) | WiseAfrica",
    });
    expect(resolveMetaTitle("Zanzibar Car Hire (USD 55)", "Car Hire")).toBe("Zanzibar Car Hire (USD 55)");
    expect(resolveMetaTitle(null, "Car Hire in Zanzibar")).toBe("Car Hire in Zanzibar");
  });
});

describe("SEO Editor RBAC permissions", () => {
  it("allows content, SEO, packages, categories, services and redirects without bookings/payments/CRM/staff access", () => {
    expect(can("seo_editor", "packages:edit")).toBe(true);
    expect(can("seo_editor", "packages:publish")).toBe(true);
    expect(can("seo_editor", "categories:edit")).toBe(true);
    expect(can("seo_editor", "content:edit")).toBe(true);
    expect(can("seo_editor", "content:publish")).toBe(true);
    expect(can("seo_editor", "services:edit")).toBe(true);
    expect(can("seo_editor", "redirects:edit")).toBe(true);
    expect(can("seo_editor", "seo:settings")).toBe(true);

    // Strictly isolated from commercial/customer/server administration
    expect(can("seo_editor", "bookings:view")).toBe(false);
    expect(can("seo_editor", "payments:view")).toBe(false);
    expect(can("seo_editor", "customers:view")).toBe(false);
    expect(can("seo_editor", "staff:manage")).toBe(false);
    expect(can("seo_editor", "settings:edit")).toBe(false);
    expect(can("seo_editor", "audit:view")).toBe(false);
  });
});
