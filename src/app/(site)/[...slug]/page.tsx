import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { stripMarkdown } from "@/lib/markdown";
import { resolveMetaTitle } from "@/lib/cms";
import { redirectIfFound } from "@/lib/server/cms";
import { PageHero } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getContentPageCached, getSettingsCached } from "@/components/site/data";
import { whatsappLink } from "@/lib/format";
import { truncate } from "@/components/site/site-utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const { slug } = await params;
  if (slug.length !== 1) return { title: "Page not found" };
  const page = await getContentPageCached("landing", slug[0]);
  if (!page) return { title: "Page not found" };
  const titleStr = page.metaTitle || page.title;
  const description = page.metaDescription || truncate(stripMarkdown(page.excerpt || page.body), 160);
  const url = `/${page.slug}`;
  const shareImage = page.ogImageUrl || page.heroImageUrl;
  return {
    title: resolveMetaTitle(page.metaTitle, page.title),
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

export default async function LandingOrRedirectPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const pathname = `/${slug.join("/")}`;

  if (slug.length === 1) {
    const page = await getContentPageCached("landing", slug[0]);
    if (page) {
      const settings = await getSettingsCached();
      const wa = whatsappLink(settings.whatsapp, `Hello WiseAfrica, I'm enquiring about ${page.title}.`);
      return (
        <>
          <PageHero
            title={page.heading || page.title}
            intro={page.excerpt}
            image={page.heroImageUrl || "/images/site/stone-town-dhow.webp"}
            imageAlt={page.heroImageAlt || page.title}
            crumbs={[{ label: page.title }]}
          />
          <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
            <RichText content={page.body} className="space-y-5 text-base leading-relaxed text-slate-700" />
            <div className="mt-12 flex flex-wrap gap-3 rounded-2xl bg-sand-100 p-6">
              <Link href="/book" className="btn btn-gold">
                Request a booking
              </Link>
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp text-white hover:brightness-110">
                  <WhatsAppIcon className="h-4 w-4" /> WhatsApp us
                </a>
              )}
              <Link href="/contact" className="btn btn-outline">
                Contact us
              </Link>
            </div>
          </div>
        </>
      );
    }
  }

  await redirectIfFound(pathname);
  notFound();
}
