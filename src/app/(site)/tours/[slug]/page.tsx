import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { redirectIfFound } from "@/lib/server/cms";
import { PackageDetail } from "@/components/site/package-detail";
import { getPackageCached, getSettingsCached, relatedPackages } from "@/components/site/data";
import { packageMetadata } from "@/components/site/package-metadata";

export async function generateMetadata({ params }: PageProps<"/tours/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const pkg = await getPackageCached(slug);
  if (!pkg) return { title: "Tour not found" };
  return packageMetadata(pkg);
}

export default async function TourPage({ params }: PageProps<"/tours/[slug]">) {
  const { slug } = await params;
  const pkg = await getPackageCached(slug);
  if (!pkg) {
    await redirectIfFound(`/tours/${slug}`);
    notFound();
  }
  if (pkg.kind === "safari") permanentRedirect(`/safaris/${pkg.slug}`);
  const [related, settings] = await Promise.all([relatedPackages(pkg), getSettingsCached()]);
  const cat = pkg.categories[0];
  return (
    <PackageDetail
      pkg={pkg}
      related={related}
      settings={settings}
      crumbs={[
        { href: "/zanzibar-tours", label: "Zanzibar Tours" },
        ...(cat ? [{ href: `/zanzibar-tours/${cat.slug}`, label: cat.name }] : []),
        { label: pkg.name },
      ]}
    />
  );
}
