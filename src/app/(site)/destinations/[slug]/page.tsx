import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { stripMarkdown } from "@/lib/markdown";
import { resolveMetaTitle } from "@/lib/cms";
import { redirectIfFound } from "@/lib/server/cms";
import { PageHero } from "@/components/site/page-hero";
import { PackageCard } from "@/components/site/package-card";
import { RichText } from "@/components/site/rich-text";
import { JsonLd } from "@/components/site/json-ld";
import { getContentPageCached, listPackagesCached } from "@/components/site/data";
import { absoluteUrl, truncate } from "@/components/site/site-utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getContentPageCached("destination", slug);
  if (!page) return { title: "Destination not found" };
  const fallbackTitle = `${page.title} Tours & Travel Guide`;
  const titleStr = page.metaTitle || fallbackTitle;
  const description = page.metaDescription || truncate(stripMarkdown(page.excerpt || page.body), 160);
  const url = `/destinations/${page.slug}`;
  const shareImage = page.ogImageUrl || page.heroImageUrl;
  return {
    title: resolveMetaTitle(page.metaTitle, fallbackTitle),
    description,
    alternates: { canonical: url },
    openGraph: {
      title: titleStr,
      description,
      url,
      images: shareImage ? [{ url: shareImage, alt: page.heroImageAlt || page.title }] : undefined,
    },
  };
}

export default async function DestinationDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getContentPageCached("destination", slug);
  if (!page) {
    await redirectIfFound(`/destinations/${slug}`);
    notFound();
  }

  const [tours, safaris] = await Promise.all([listPackagesCached("zanzibar_tour"), listPackagesCached("safari")]);
  const needle = (page.destinationMatch || page.title).trim().toLowerCase();
  const matching = [...tours, ...safaris]
    .filter((p) => {
      if (!needle) return false;
      const hay = `${p.name} ${p.destination ?? ""} ${p.circuit ?? ""} ${p.shortDescription ?? ""}`.toLowerCase();
      return hay.includes(needle);
    })
    .slice(0, 6);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "TouristDestination",
          name: page.title,
          description: page.metaDescription || truncate(stripMarkdown(page.excerpt || page.body), 250),
          url: absoluteUrl(`/destinations/${page.slug}`),
          ...(page.heroImageUrl ? { image: absoluteUrl(page.heroImageUrl) } : {}),
        }}
      />

      <PageHero
        eyebrow="Destination Guide"
        title={page.heading || page.title}
        intro={page.excerpt}
        image={page.heroImageUrl || "/images/site/zanzibar.webp"}
        imageAlt={page.heroImageAlt || page.title}
        crumbs={[{ href: "/destinations", label: "Destinations" }, { label: page.title }]}
      />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {page.body && (
          <div className="max-w-3xl">
            <RichText content={page.body} className="space-y-5 text-base leading-relaxed text-slate-700" />
          </div>
        )}

        {matching.length > 0 && (
          <section className="mt-14 border-t border-slate-200 pt-12" aria-labelledby="dest-packages">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="dest-packages" className="text-2xl font-bold text-navy-900 sm:text-3xl">
                  Tours &amp; safaris in {page.title}
                </h2>
                <p className="mt-1 text-sm text-slate-600">Clear USD pricing confirmed before you pay.</p>
              </div>
              <Link href="/book" className="btn btn-gold">
                Request a custom trip
              </Link>
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {matching.map((p) => (
                <PackageCard key={p.id} pkg={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
