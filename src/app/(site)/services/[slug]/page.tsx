import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Car, Check, Info } from "lucide-react";
import { formatMoney } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import { stripMarkdown } from "@/lib/markdown";
import { resolveMetaTitle, servicePublicPath } from "@/lib/cms";
import { redirectIfFound } from "@/lib/server/cms";
import { Breadcrumbs } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { JsonLd } from "@/components/site/json-ld";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getServiceCached, getSettingsCached, listServicesCached } from "@/components/site/data";
import { absoluteUrl, truncate } from "@/components/site/site-utils";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const svc = await getServiceCached(slug);
  if (!svc) return { title: "Service not found" };
  const titleStr = svc.metaTitle || `${svc.name} in Zanzibar`;
  const description =
    svc.metaDescription ||
    truncate(stripMarkdown(svc.shortDescription || svc.description), 160) ||
    `${svc.name} with WiseAfrica Travel & Tours.`;
  const url = servicePublicPath(svc.slug);
  return {
    title: resolveMetaTitle(svc.metaTitle, `${svc.name} in Zanzibar`),
    description,
    alternates: { canonical: url },
    openGraph: {
      title: titleStr,
      description,
      url,
      images: svc.imageUrl ? [{ url: svc.imageUrl, alt: svc.imageAlt || svc.name }] : undefined,
    },
  };
}

export default async function ServiceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const svc = await getServiceCached(slug);
  if (!svc) {
    await redirectIfFound(servicePublicPath(slug));
    notFound();
  }
  const [settings, allServices] = await Promise.all([getSettingsCached(), listServicesCached()]);
  const otherServices = allServices.filter((s) => s.id !== svc.id);
  const wa = whatsappLink(settings.whatsapp, `Hello WiseAfrica, I'd like to book ${svc.name}.`);
  const url = absoluteUrl(servicePublicPath(svc.slug));

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: svc.name,
          description: truncate(stripMarkdown(svc.shortDescription || svc.description), 300),
          url,
          provider: { "@type": "TravelAgency", name: settings.companyName, url: absoluteUrl("/") },
          ...(svc.priceAmount
            ? {
                offers: {
                  "@type": "Offer",
                  price: Number(svc.priceAmount).toFixed(2),
                  priceCurrency: svc.currency,
                  availability: "https://schema.org/InStock",
                  url,
                },
              }
            : {}),
        }}
      />

      <div className="border-b border-slate-200 bg-sand-50">
        <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6 lg:px-8">
          <Breadcrumbs crumbs={[{ href: "/services", label: "Services" }, { label: svc.name }]} light={false} />
          <h1 className="mt-4 max-w-4xl text-3xl leading-tight font-extrabold text-navy-900 sm:text-5xl">
            {svc.heading || svc.name}
          </h1>
          {svc.shortDescription && <p className="mt-3 max-w-2xl text-lg text-slate-600">{svc.shortDescription}</p>}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {svc.imageUrl && (
          <div className="relative aspect-[21/9] overflow-hidden rounded-2xl bg-navy-50">
            <Image
              src={svc.imageUrl}
              alt={svc.imageAlt || svc.name}
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
          </div>
        )}

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0 space-y-10">
            {svc.description && (
              <section aria-labelledby="svc-overview">
                <h2 id="svc-overview" className="text-2xl font-bold text-navy-900">
                  Service details
                </h2>
                <RichText content={svc.description} className="mt-4 space-y-4 leading-relaxed text-slate-600" />
              </section>
            )}

            {svc.vehicleOptions.length > 0 && (
              <section aria-labelledby="svc-vehicles">
                <h2 id="svc-vehicles" className="text-2xl font-bold text-navy-900">
                  Available vehicle options
                </h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-3">
                  {svc.vehicleOptions.map((v) => (
                    <div key={v} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center gap-2 font-bold text-navy-900">
                        <Car className="h-5 w-5 text-ocean-600" aria-hidden="true" />
                        <span>{v}</span>
                      </div>
                      <Link
                        href={`/book?service=${encodeURIComponent(svc.slug)}&vehicle=${encodeURIComponent(v)}`}
                        className="btn btn-outline mt-4 w-full text-xs"
                      >
                        Request {v}
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {svc.highlights.length > 0 && (
              <section aria-labelledby="svc-highlights">
                <h2 id="svc-highlights" className="text-2xl font-bold text-navy-900">
                  What&apos;s included
                </h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {svc.highlights.map((h, i) => (
                    <li key={i} className="flex gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-sm text-slate-700">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="order-first lg:order-none">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-navy-900/5 lg:sticky lg:top-28">
              <p className="text-xs font-semibold tracking-wide text-ocean-600 uppercase">Price</p>
              <div className="mt-1 text-3xl font-extrabold text-navy-900">
                {svc.priceAmount ? formatMoney(svc.priceAmount, svc.currency) : "Price on Request"}
              </div>
              {svc.priceAmount && <p className="text-sm text-slate-500">{svc.priceUnit}</p>}

              <p className="mt-4 flex gap-2 rounded-lg bg-gold-100/70 p-3 text-sm text-navy-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Send a booking request now — we confirm availability and final details before you pay.</span>
              </p>

              <Link href={`/book?service=${encodeURIComponent(svc.slug)}`} className="btn btn-gold mt-4 w-full py-3 text-base">
                Book {svc.name} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn mt-3 w-full border border-whatsapp/30 bg-white text-whatsapp hover:bg-emerald-50"
                >
                  <WhatsAppIcon className="h-4 w-4" /> Ask on WhatsApp
                </a>
              )}
            </div>
          </aside>
        </div>

        {otherServices.length > 0 && (
          <section className="mt-16 border-t border-slate-200 pt-10">
            <h2 className="text-2xl font-bold text-navy-900">Other services</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {otherServices.map((o) => (
                <Link
                  key={o.id}
                  href={servicePublicPath(o.slug)}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-navy-900"
                >
                  <div>
                    <h3 className="font-bold text-navy-900">{o.name}</h3>
                    {o.shortDescription && <p className="mt-1 text-sm text-slate-600">{o.shortDescription}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-bold text-navy-900">
                      {o.priceAmount ? formatMoney(o.priceAmount, o.currency) : "On request"}
                    </div>
                    {o.priceAmount && <div className="text-xs text-slate-500">{o.priceUnit}</div>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
