import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { formatDate } from "@/lib/format";
import { stripMarkdown } from "@/lib/markdown";
import { resolveMetaTitle } from "@/lib/cms";
import { redirectIfFound } from "@/lib/server/cms";
import { Breadcrumbs } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { JsonLd } from "@/components/site/json-ld";
import { getContentPageCached, getSettingsCached, listContentPagesCached } from "@/components/site/data";
import { absoluteUrl, truncate } from "@/components/site/site-utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getContentPageCached("blog", slug);
  if (!post) return { title: "Article not found" };
  const titleStr = post.metaTitle || post.title;
  const description = post.metaDescription || truncate(stripMarkdown(post.excerpt || post.body), 160);
  const url = `/blog/${post.slug}`;
  const shareImage = post.ogImageUrl || post.heroImageUrl;
  return {
    title: resolveMetaTitle(post.metaTitle, post.title),
    description,
    alternates: { canonical: url },
    openGraph: {
      title: titleStr,
      description,
      url,
      type: "article",
      ...(post.publishedAt ? { publishedTime: post.publishedAt.toISOString() } : {}),
      images: shareImage ? [{ url: shareImage, alt: post.heroImageAlt || post.title }] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getContentPageCached("blog", slug);
  if (!post) {
    await redirectIfFound(`/blog/${slug}`);
    notFound();
  }
  const [settings, recent] = await Promise.all([getSettingsCached(), listContentPagesCached("blog")]);
  const others = recent.filter((p) => p.id !== post.id).slice(0, 3);
  const url = absoluteUrl(`/blog/${post.slug}`);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: post.heading || post.title,
          description: post.metaDescription || truncate(stripMarkdown(post.excerpt || post.body), 200),
          url,
          ...(post.heroImageUrl ? { image: [absoluteUrl(post.heroImageUrl)] } : {}),
          ...(post.publishedAt ? { datePublished: post.publishedAt.toISOString() } : {}),
          dateModified: post.updatedAt.toISOString(),
          author: { "@type": "Person", name: post.authorName || settings.companyName },
          publisher: { "@type": "Organization", name: settings.companyName, url: absoluteUrl("/") },
        }}
      />

      <article>
        <header className="border-b border-slate-200 bg-sand-50">
          <div className="mx-auto max-w-4xl px-4 pt-6 pb-10 sm:px-6 lg:px-8">
            <Breadcrumbs crumbs={[{ href: "/blog", label: "Blog" }, { label: post.title }]} light={false} />
            <h1 className="mt-5 text-3xl leading-tight font-extrabold text-navy-900 sm:text-5xl">
              {post.heading || post.title}
            </h1>
            <p className="mt-4 text-sm text-slate-500">
              {post.publishedAt ? formatDate(post.publishedAt) : formatDate(post.updatedAt)}
              {post.authorName ? ` · By ${post.authorName}` : ""}
            </p>
            {post.excerpt && <p className="mt-4 text-lg leading-relaxed text-slate-700">{post.excerpt}</p>}
          </div>
        </header>

        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          {post.heroImageUrl && (
            <div className="relative mb-10 aspect-[16/9] overflow-hidden rounded-2xl bg-navy-50">
              <Image
                src={post.heroImageUrl}
                alt={post.heroImageAlt || post.title}
                fill
                priority
                sizes="(min-width: 1024px) 896px, 100vw"
                className="object-cover"
              />
            </div>
          )}

          <RichText content={post.body} className="space-y-5 text-base leading-relaxed text-slate-700" />

          <div className="mt-12 rounded-2xl bg-sand-100 p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Ready to plan your Zanzibar or Tanzania trip?</h2>
              <p className="mt-1 text-sm text-slate-600">Send us your dates and we&apos;ll help you put together a clear itinerary.</p>
            </div>
            <div className="mt-4 flex gap-3 sm:mt-0 sm:shrink-0">
              <Link href="/book" className="btn btn-gold">Request a booking</Link>
              <Link href="/contact" className="btn btn-outline">Contact us</Link>
            </div>
          </div>

          <div className="mt-8">
            <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800 hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to all articles
            </Link>
          </div>
        </div>
      </article>

      {others.length > 0 && (
        <section className="mx-auto mt-6 max-w-7xl border-t border-slate-200 px-4 pt-12 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-navy-900">More travel guides</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            {others.map((o) => (
              <Link key={o.id} href={`/blog/${o.slug}`} className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-navy-900">
                <h3 className="font-bold text-navy-900">{o.title}</h3>
                {o.excerpt && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{o.excerpt}</p>}
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
