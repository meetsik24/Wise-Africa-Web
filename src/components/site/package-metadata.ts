import type { Metadata } from "next";
import type { FullPackage } from "@/lib/server/catalog";
import { headlinePrice } from "@/lib/pricing";
import { stripMarkdown } from "@/lib/markdown";
import { packageHref } from "@/components/site/package-card";
import { truncate } from "@/components/site/site-utils";

export function packageMetadata(pkg: FullPackage): Metadata {
  const price = headlinePrice(pkg.priceOptions);
  const base = truncate(stripMarkdown(pkg.shortDescription || pkg.description), 120);
  const fallbackDescription = truncate(
    [base, pkg.durationLabel ? `Duration: ${pkg.durationLabel}.` : "", price && !price.priceOnRequest ? `${price.priceText}.` : ""]
      .filter(Boolean)
      .join(" "),
    160,
  );
  const description = pkg.metaDescription?.trim() || fallbackDescription;
  const title = pkg.metaTitle?.trim() || (pkg.kind === "safari" ? `${pkg.name} | Tanzania Safari` : `${pkg.name} | Zanzibar Tour`);
  const url = packageHref(pkg);
  const shareImage = pkg.ogImageUrl?.trim() || pkg.primaryImage;
  const primaryAlt = pkg.images.find((i) => i.isPrimary)?.alt || pkg.name;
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
      images: shareImage ? [{ url: shareImage, alt: primaryAlt }] : undefined,
    },
    twitter: { card: "summary_large_image", title, description, images: shareImage ? [shareImage] : undefined },
  };
}
