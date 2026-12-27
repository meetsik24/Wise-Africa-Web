import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { stripMarkdown } from "@/lib/markdown";
import { PageHero } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { getSitePageCached, listContentPagesCached, getSiteTextCached } from "@/components/site/data";
import { truncate } from "@/components/site/site-utils";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("destinations");
  return {
    title: override?.metaTitle || "Destinations in Zanzibar & Tanzania",
    description:
      override?.metaDescription ||
      "Explore Zanzibar beaches, Stone Town, Serengeti, Ngorongoro Crater, Mikumi, Nyerere and more destinations with WiseAfrica Travel & Tours.",
    alternates: { canonical: "/destinations" },
  };
}

export default async function DestinationsIndexPage() {
  const [destinations, override, t] = await Promise.all([
    listContentPagesCached("destination"),
    getSitePageCached("destinations"),
    getSiteTextCached(),
  ]);

  return (
    <>
      <PageHero
        eyebrow={t["destinations.eyebrow"]}
        title={override?.heading || "Zanzibar & Tanzania Destinations"}
        intro={
          override?.excerpt ||
          "Discover our destination guides across Zanzibar Island and Tanzania's iconic national parks, with linked tours and safaris."
        }
        image={override?.heroImageUrl || "/images/site/safari.webp"}
        imageAlt={override?.heroImageAlt || "Tanzania wildlife safari destination"}
        crumbs={[{ label: "Destinations" }]}
      />

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {destinations.length === 0 ? (
          <div className="rounded-2xl bg-sand-50 p-10 text-center">
            <p className="text-slate-600">Destination guides will appear here once published from the Admin Dashboard.</p>
            <div className="mt-4 flex justify-center gap-3">
              <Link href="/zanzibar-tours" className="btn btn-primary">Zanzibar Tours</Link>
              <Link href="/safaris" className="btn btn-outline">Tanzania Safaris</Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((dest) => {
              const summary = dest.excerpt || truncate(stripMarkdown(dest.body), 150);
              return (
                <Link
                  key={dest.id}
                  href={`/destinations/${dest.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-navy-900 hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] bg-navy-900">
                    <Image
                      src={dest.heroImageUrl || "/images/site/zanzibar.webp"}
                      alt={dest.heroImageAlt || dest.title}
                      fill
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h2 className="text-xl font-bold text-navy-900 group-hover:text-ocean-600">{dest.title}</h2>
                    {summary && <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{summary}</p>}
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-800">
                      Explore destination <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {override?.body && (
          <div className="mt-14 max-w-3xl">
            <RichText content={override.body} />
          </div>
        )}
      </section>
    </>
  );
}
