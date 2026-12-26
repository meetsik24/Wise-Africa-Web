import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { ZANZIBAR_CLIPS } from "@/components/site/hero-clips";
import { PackageCard } from "@/components/site/package-card";
import { JsonLd } from "@/components/site/json-ld";
import { RichText } from "@/components/site/rich-text";
import { getSitePageCached, groupByCategory, listCategoriesCached, listPackagesCached } from "@/components/site/data";
import { absoluteUrl } from "@/components/site/site-utils";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("zanzibar-tours");
  const title = override?.metaTitle || "Zanzibar Tours: Boat Trips, Stone Town, Spice Farms & Beaches";
  const description =
    override?.metaDescription ||
    "All Zanzibar tours in one place: boat trips and snorkelling, Stone Town and spice tours, Jozani Forest, beaches, adventure activities and combination days. Prices in USD per person.";
  return {
    title,
    description,
    alternates: { canonical: "/zanzibar-tours" },
    openGraph: {
      title,
      description,
      url: "/zanzibar-tours",
      images: [override?.ogImageUrl || override?.heroImageUrl || "/images/site/zanzibar.webp"],
    },
  };
}

export default async function ZanzibarToursPage() {
  const [categories, tours, override] = await Promise.all([
    listCategoriesCached("zanzibar_tour"),
    listPackagesCached("zanzibar_tour"),
    getSitePageCached("zanzibar-tours"),
  ]);
  const groups = groupByCategory(categories, tours).filter((g) => g.packages.length > 0);
  const uncategorised = tours.filter((t) => t.categories.length === 0);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Zanzibar Tours",
          itemListElement: tours.map((t, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/tours/${t.slug}`), name: t.name })),
        }}
      />
      <PageHero
        eyebrow="Karibu Zanzibar"
        title={override?.heading || "Zanzibar Tours"}
        intro={
          override?.excerpt ||
          "Boat trips to the sandbanks and reefs, Stone Town, spice farms, Jozani Forest, the beaches and activities on land and sea. Prices are per person in USD."
        }
        image={override?.heroImageUrl || "/images/site/zanzibar.webp"}
        imageAlt={override?.heroImageAlt}
        clips={override?.heroImageUrl ? undefined : ZANZIBAR_CLIPS}
        crumbs={[{ label: "Zanzibar Tours" }]}
      >
        <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white ring-1 ring-white/20 backdrop-blur">
          {tours.length} tours in {groups.length} categories
        </p>
      </PageHero>

      <nav
        aria-label="Tour categories"
        className="sticky top-[68px] z-30 border-b border-slate-200 bg-white/95 backdrop-blur sm:top-[96px]"
      >
        <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] sm:px-6 lg:px-8">
          {groups.map(({ category, packages }) => (
            <a
              key={category.id}
              href={`#${category.slug}`}
              className="shrink-0 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium whitespace-nowrap text-slate-700 transition hover:border-navy-900 hover:bg-navy-900 hover:text-white"
            >
              {category.name} <span className="ml-1 text-xs opacity-70">{packages.length}</span>
            </a>
          ))}
        </div>
      </nav>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="mt-8 flex items-start gap-2 rounded-xl bg-sand-100 p-4 text-sm text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-800" aria-hidden="true" />
          <span>
            Listed prices are per person in USD for shared tours. Private tours are <strong>Price on Request</strong>: we send a
            separate quotation. Prices are indicative; WiseAfrica confirms your final price before payment.
          </span>
        </p>

        {groups.map(({ category, packages }, gi) => (
          <section key={category.id} id={category.slug} aria-labelledby={`${category.slug}-title`} className="scroll-mt-40 pt-14">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-sm font-semibold text-ocean-600">
                  {String(gi + 1).padStart(2, "0")} · {packages.length} tour{packages.length === 1 ? "" : "s"}
                </p>
                <h2 id={`${category.slug}-title`} className="mt-1 text-2xl font-bold text-navy-900 sm:text-3xl">
                  {category.name}
                </h2>
                {category.description && <p className="mt-2 text-slate-600">{category.description}</p>}
              </div>
              <Link
                href={`/zanzibar-tours/${category.slug}`}
                className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-navy-800 hover:text-navy-600"
              >
                View category <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {packages.map((p, i) => (
                <PackageCard key={p.id} pkg={p} priority={gi === 0 && i < 3} />
              ))}
            </div>
          </section>
        ))}

        {uncategorised.length > 0 && (
          <section aria-labelledby="more-tours" className="pt-14">
            <h2 id="more-tours" className="text-2xl font-bold text-navy-900 sm:text-3xl">More Zanzibar tours</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {uncategorised.map((p) => (
                <PackageCard key={p.id} pkg={p} />
              ))}
            </div>
          </section>
        )}
        {override?.body && (
          <section className="max-w-3xl pt-14">
            <RichText content={override.body} />
          </section>
        )}
      </div>
    </>
  );
}
