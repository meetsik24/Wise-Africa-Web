import type { Metadata } from "next";
import { PageHero } from "@/components/site/page-hero";
import { SAFARI_CLIPS } from "@/components/site/hero-clips";
import { SafariBrowser } from "@/components/site/safari-browser";
import { JsonLd } from "@/components/site/json-ld";
import { listCategoriesCached, listPackagesCached } from "@/components/site/data";
import { absoluteUrl, firstParam } from "@/components/site/site-utils";

export async function generateMetadata({ searchParams }: PageProps<"/safaris">): Promise<Metadata> {
  const sp = await searchParams;
  const categorySlug = firstParam(sp.category);
  const categories = await listCategoriesCached("safari");
  const cat = categories.find((c) => c.slug === categorySlug);
  const title = cat ? `${cat.name}: Tanzania Safaris` : "Tanzania Safaris: Serengeti, Ngorongoro, Nyerere and more";
  return {
    title,
    description:
      cat?.description ??
      "Tanzania safaris from Arusha, Dar es Salaam and Zanzibar: budget to luxury, fly-in safaris and the northern, southern and western circuits. Shared and private options.",
    // filtered views point at the canonical category page
    alternates: { canonical: cat ? `/safaris/category/${cat.slug}` : "/safaris" },
    openGraph: { title, url: "/safaris", images: ["/images/site/safari.webp"] },
  };
}

export default async function SafarisPage({ searchParams }: PageProps<"/safaris">) {
  const sp = await searchParams;
  const [categories, safaris] = await Promise.all([listCategoriesCached("safari"), listPackagesCached("safari")]);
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
        eyebrow="Tanzania wildlife"
        title="Tanzania Safaris"
        intro="From a day in Tarangire to fly-in chimpanzee treks in the far west. Safaris start from Arusha, Dar es Salaam or Zanzibar, shared or private."
        image="/images/site/safari.webp"
        clips={SAFARI_CLIPS}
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
    </>
  );
}
