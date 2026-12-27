import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import { SAFARI_CLIPS } from "@/components/site/hero-clips";
import { SafariBrowser } from "@/components/site/safari-browser";
import { JsonLd } from "@/components/site/json-ld";
import { RichText } from "@/components/site/rich-text";
import { getSitePageCached, listCategoriesCached, listPackagesCached, getSiteTextCached } from "@/components/site/data";
import { absoluteUrl, firstParam } from "@/components/site/site-utils";

export async function generateMetadata({ searchParams }: PageProps<"/safaris">): Promise<Metadata> {
  const sp = await searchParams;
  const categorySlug = firstParam(sp.category);
  const [categories, override] = await Promise.all([listCategoriesCached("safari"), getSitePageCached("safaris")]);
  const cat = categories.find((c) => c.slug === categorySlug);
  const title = cat
    ? cat.metaTitle || `${cat.name}: Tanzania Safaris`
    : override?.metaTitle || "Tanzania Safaris: Serengeti, Ngorongoro, Nyerere and more";
  const description = cat
    ? cat.metaDescription || cat.description || `${cat.name} in Tanzania with WiseAfrica Travel & Tours.`
    : override?.metaDescription ||
      "Tanzania safaris from Arusha, Dar es Salaam and Zanzibar: budget to luxury, fly-in safaris and the northern, southern and western circuits. Shared and private options.";
  return {
    title,
    description,
    // filtered views point at the canonical category page
    alternates: { canonical: cat ? `/safaris/category/${cat.slug}` : "/safaris" },
    openGraph: { title, description, url: "/safaris", images: [override?.ogImageUrl || override?.heroImageUrl || "/images/site/safari.webp"] },
  };
}

export default async function SafarisPage({ searchParams }: PageProps<"/safaris">) {
  const sp = await searchParams;
  const [categories, safaris, override, t] = await Promise.all([
    listCategoriesCached("safari"),
    listPackagesCached("safari"),
    getSitePageCached("safaris"),
    getSiteTextCached(),
  ]);
  const activeCategory = categories.find((c) => c.slug === firstParam(sp.category)) ?? null;
  const activeFrom = firstParam(sp.from)?.toLowerCase() || null;

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Tanzania Safaris",
          itemListElement: safaris.map((s, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(`/safaris/${s.slug}`), name: s.name })),
        }}
      />
      <PageHero
        eyebrow={t["safaris.eyebrow"]}
        title={override?.heading || "Tanzania Safaris"}
        intro={
          override?.excerpt ||
          "From a day in Tarangire to fly-in chimpanzee treks in the far west. Safaris start from Arusha, Dar es Salaam or Zanzibar, shared or private."
        }
        image={override?.heroImageUrl || "/images/site/safari.webp"}
        imageAlt={override?.heroImageAlt}
        clips={override?.heroImageUrl ? undefined : SAFARI_CLIPS}
        crumbs={[{ label: "Safaris" }]}
      />
      <SafariBrowser
        categories={categories}
        safaris={safaris}
        activeCategory={activeCategory}
        activeFrom={activeFrom}
        hrefFor={(category, from) => {
          const q = new URLSearchParams();
          if (category) q.set("category", category);
          if (from) q.set("from", from);
          const s = q.toString();
          return s ? `/safaris?${s}` : "/safaris";
        }}
      />
      {override?.body && (
        <section className="mx-auto max-w-4xl px-4 pt-12 sm:px-6 lg:px-8">
          <RichText content={override.body} />
        </section>
      )}
    </>
  );
}
