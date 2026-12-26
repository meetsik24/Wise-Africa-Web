import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirectIfFound } from "@/lib/server/cms";
import { PageHero } from "@/components/site/page-hero";
import { SafariBrowser } from "@/components/site/safari-browser";
import { listCategoriesCached, listPackagesCached } from "@/components/site/data";
import { firstParam } from "@/components/site/site-utils";

export async function generateMetadata({ params }: PageProps<"/safaris/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const cat = (await listCategoriesCached("safari")).find((c) => c.slug === slug);
  if (!cat) return { title: "Category not found" };
  const title = cat.metaTitle || `${cat.name}: Tanzania Safaris`;
  const description = cat.metaDescription || cat.description || `${cat.name} in Tanzania with WiseAfrica Travel & Tours.`;
  return {
    title,
    description,
    alternates: { canonical: `/safaris/category/${cat.slug}` },
    openGraph: {
      title,
      description,
      url: `/safaris/category/${cat.slug}`,
      images: cat.imageUrl ? [{ url: cat.imageUrl, alt: cat.imageAlt || cat.name }] : undefined,
    },
  };
}

export default async function SafariCategoryPage({ params, searchParams }: PageProps<"/safaris/category/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [categories, safaris] = await Promise.all([listCategoriesCached("safari"), listPackagesCached("safari")]);
  const activeCategory = categories.find((c) => c.slug === slug);
  if (!activeCategory) {
    await redirectIfFound(`/safaris/category/${slug}`);
    notFound();
  }
  const first = safaris.find((s) => s.categories.some((c) => c.id === activeCategory.id));

  return (
    <>
      <PageHero
        eyebrow="Tanzania Safaris"
        title={activeCategory.heading || activeCategory.name}
        intro={activeCategory.description}
        image={activeCategory.imageUrl ?? first?.primaryImage ?? "/images/site/safari.webp"}
        imageAlt={activeCategory.imageAlt || activeCategory.name}
        crumbs={[{ href: "/safaris", label: "Safaris" }, { label: activeCategory.name }]}
      />
      <SafariBrowser
        categories={categories}
        safaris={safaris}
        activeCategory={{ ...activeCategory, description: null }}
        activeFrom={firstParam(sp.from)?.toLowerCase() || null}
        hrefFor={(category, from) => {
          const base = category ? `/safaris/category/${category}` : "/safaris";
          return from ? `${base}?from=${encodeURIComponent(from)}` : base;
        }}
      />
    </>
  );
}
