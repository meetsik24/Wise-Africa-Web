import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { redirectIfFound } from "@/lib/server/cms";
import { PageHero } from "@/components/site/page-hero";
import { PackageCard } from "@/components/site/package-card";
import { listCategoriesCached, listPackagesCached } from "@/components/site/data";

async function load(slug: string) {
  const categories = await listCategoriesCached("zanzibar_tour");
  const category = categories.find((c) => c.slug === slug);
  return { categories, category };
}

export async function generateMetadata({ params }: PageProps<"/zanzibar-tours/[category]">): Promise<Metadata> {
  const { category: slug } = await params;
  const { category } = await load(slug);
  if (!category) return { title: "Category not found" };
  const title = category.metaTitle || `${category.name} in Zanzibar`;
  const description = category.metaDescription || category.description || `${category.name} in Zanzibar with clear prices in USD per person.`;
  return {
    title,
    description,
    alternates: { canonical: `/zanzibar-tours/${category.slug}` },
    openGraph: {
      title,
      description,
      url: `/zanzibar-tours/${category.slug}`,
      images: category.imageUrl ? [{ url: category.imageUrl, alt: category.imageAlt || category.name }] : undefined,
    },
  };
}

export default async function ZanzibarCategoryPage({ params }: PageProps<"/zanzibar-tours/[category]">) {
  const { category: slug } = await params;
  const { categories, category } = await load(slug);
  if (!category) {
    await redirectIfFound(`/zanzibar-tours/${slug}`);
    notFound();
  }
  const tours = (await listPackagesCached("zanzibar_tour")).filter((t) => t.categories.some((c) => c.id === category.id));

  return (
    <>
      <PageHero
        eyebrow="Zanzibar Tours"
        title={category.heading || category.name}
        intro={category.description}
        image={category.imageUrl ?? tours[0]?.primaryImage ?? "/images/site/zanzibar.webp"}
        imageAlt={category.imageAlt || category.name}
        crumbs={[{ href: "/zanzibar-tours", label: "Zanzibar Tours" }, { label: category.name }]}
      />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav aria-label="Tour categories" className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
          <Link
            href="/zanzibar-tours"
            className="shrink-0 rounded-full border border-slate-200 px-4 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:border-navy-900"
          >
            All tours
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={`/zanzibar-tours/${c.slug}`}
              aria-current={c.id === category.id ? "page" : undefined}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
                c.id === category.id
                  ? "border-navy-900 bg-navy-900 text-white"
                  : "border-slate-200 text-slate-700 hover:border-navy-900"
              }`}
            >
              {c.name}
            </Link>
          ))}
        </nav>
        <p className="mt-6 text-sm text-slate-600">
          {tours.length} tour{tours.length === 1 ? "" : "s"} · Prices in USD per person (shared). Private tours: Price on Request.
        </p>
        {tours.length === 0 ? (
          <p className="mt-10 rounded-2xl bg-sand-50 p-10 text-center text-slate-600">
            No tours in this category yet.{" "}
            <Link href="/zanzibar-tours" className="font-semibold text-navy-800 underline">
              See all Zanzibar tours
            </Link>
          </p>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {tours.map((p, i) => (
              <PackageCard key={p.id} pkg={p} priority={i < 3} headingLevel="h2" />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
