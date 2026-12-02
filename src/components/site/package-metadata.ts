import type { Metadata } from "next";
import type { FullPackage } from "@/lib/server/catalog";
import { headlinePrice } from "@/lib/pricing";
import { packageHref } from "@/components/site/package-card";
import { truncate } from "@/components/site/site-utils";

export function packageMetadata(pkg: FullPackage): Metadata {
  const price = headlinePrice(pkg.priceOptions);
  const base = truncate(pkg.shortDescription || pkg.description, 120);
  const description = truncate(
    [base, pkg.durationLabel ? `Duration: ${pkg.durationLabel}.` : "", price && !price.priceOnRequest ? `${price.priceText}.` : ""]
      .filter(Boolean)
      .join(" "),
    160,
  );
  const title = pkg.kind === "safari" ? `${pkg.name} — Tanzania Safari` : `${pkg.name} — Zanzibar Tour`;
  const url = packageHref(pkg);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      siteName: "WiseAfrica Travel & Tours",
      images: pkg.primaryImage ? [{ url: pkg.primaryImage, alt: pkg.name }] : undefined,
    },
    twitter: { card: "summary_large_image", title, description, images: pkg.primaryImage ? [pkg.primaryImage] : undefined },
  };
}
