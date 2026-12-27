import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDate } from "@/lib/format";
import { stripMarkdown } from "@/lib/markdown";
import { PageHero } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { getSitePageCached, listContentPagesCached, getSiteTextCached } from "@/components/site/data";
import { truncate } from "@/components/site/site-utils";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("blog");
  return {
    title: override?.metaTitle || "Travel Blog & Zanzibar / Tanzania Guides",
    description:
      override?.metaDescription ||
      "Travel tips, safari planning guides, best times to visit Zanzibar and insider advice from WiseAfrica Travel & Tours.",
    alternates: { canonical: "/blog" },
  };
}

export default async function BlogIndexPage() {
  const [posts, override, t] = await Promise.all([listContentPagesCached("blog"), getSitePageCached("blog"), getSiteTextCached()]);

  return (
    <>
      <PageHero
        eyebrow={t["blog.eyebrow"]}
        title={override?.heading || "Travel Blog & Guides"}
        intro={override?.excerpt || "Planning guides, destination tips and stories from Zanzibar and Tanzania's national parks."}
        image={override?.heroImageUrl || "/images/site/stone-town-dhow.webp"}
        imageAlt={override?.heroImageAlt || "Zanzibar dhow sailing near Stone Town"}
        crumbs={[{ label: "Blog" }]}
      />

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {posts.length === 0 ? (
          <div className="rounded-2xl bg-sand-50 p-10 text-center">
            <p className="text-slate-600">New travel guides are coming soon.</p>
            <div className="mt-4 flex justify-center gap-3">
              <Link href="/zanzibar-tours" className="btn btn-primary">Explore Zanzibar Tours</Link>
              <Link href="/safaris" className="btn btn-outline">Explore Safaris</Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => {
              const summary = post.excerpt || truncate(stripMarkdown(post.body), 160);
              return (
                <article
                  key={post.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  <Link href={`/blog/${post.slug}`} className="relative block aspect-[16/10] bg-navy-900">
                    <Image
                      src={post.heroImageUrl || "/images/site/zanzibar.webp"}
                      alt={post.heroImageAlt || post.title}
                      fill
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition duration-500 hover:scale-105"
                    />
                  </Link>
                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs font-medium text-slate-500">
                      {post.publishedAt ? formatDate(post.publishedAt) : formatDate(post.updatedAt)}
                      {post.authorName ? ` · ${post.authorName}` : ""}
                    </p>
                    <h2 className="mt-2 text-xl font-bold text-navy-900">
                      <Link href={`/blog/${post.slug}`} className="hover:text-ocean-600">
                        {post.title}
                      </Link>
                    </h2>
                    {summary && <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{summary}</p>}
                    <Link href={`/blog/${post.slug}`} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-ocean-600">
                      Read article <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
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
