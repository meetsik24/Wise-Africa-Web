import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Car, Check } from "lucide-react";
import { formatMoney } from "@/lib/pricing";
import { servicePublicPath } from "@/lib/cms";
import { PageHero } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { JsonLd } from "@/components/site/json-ld";
import { getSitePageCached, listServicesCached, getSiteTextCached } from "@/components/site/data";
import { absoluteUrl } from "@/components/site/site-utils";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("services");
  const title = override?.metaTitle || "Services: Transfers & Car Hire in Zanzibar";
  const description =
    override?.metaDescription ||
    "Airport, hotel and destination transfers (USD 25) and Zanzibar car hire (USD 55 — Toyota Alphard, Toyota Noah and Volkswagen) with WiseAfrica Travel & Tours.";
  return {
    title,
    description,
    alternates: { canonical: "/services" },
    openGraph: {
      title,
      description,
      url: "/services",
      images: override?.ogImageUrl || override?.heroImageUrl ? [override.ogImageUrl || override.heroImageUrl!] : ["/images/site/stone-town-street.webp"],
    },
  };
}

export default async function ServicesPage() {
  const [servicesList, override, t] = await Promise.all([listServicesCached(), getSitePageCached("services"), getSiteTextCached()]);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "WiseAfrica Travel Services",
          itemListElement: servicesList.map((s, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: s.name,
            url: absoluteUrl(servicePublicPath(s.slug)),
          })),
        }}
      />

      <PageHero
        eyebrow={t["services.eyebrow"]}
        title={override?.heading || "Transfers & Car Hire"}
        intro={
          override?.excerpt ||
          "Private airport, hotel and destination transfers, plus comfortable vehicles for hire across Zanzibar. Transparent USD pricing confirmed before travel."
        }
        image={override?.heroImageUrl || "/images/site/stone-town-street.webp"}
        imageAlt={override?.heroImageAlt || "WiseAfrica transport and car hire services in Zanzibar"}
        crumbs={[{ label: "Services" }]}
      />

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        {servicesList.length === 0 ? (
          <p className="rounded-2xl bg-sand-50 p-10 text-center text-slate-600">
            Services are being updated. Please{" "}
            <Link href="/contact" className="font-semibold text-navy-800 underline">
              contact us
            </Link>{" "}
            for transfers or car hire.
          </p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            {servicesList.map((svc) => (
              <article
                key={svc.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="relative aspect-[16/9] bg-navy-900">
                  <Image
                    src={svc.imageUrl || "/images/site/stone-town-street.webp"}
                    alt={svc.imageAlt || svc.name}
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="object-cover"
                  />
                  <div className="absolute right-4 bottom-4 rounded-xl bg-navy-950/90 px-4 py-2 text-right text-white backdrop-blur">
                    <div className="text-xl font-extrabold text-gold-400">
                      {svc.priceAmount ? formatMoney(svc.priceAmount, svc.currency) : "Price on Request"}
                    </div>
                    {svc.priceAmount && <div className="text-xs text-navy-100">{svc.priceUnit}</div>}
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <h2 className="text-2xl font-bold text-navy-900">
                    <Link href={servicePublicPath(svc.slug)} className="hover:text-ocean-600">
                      {svc.name}
                    </Link>
                  </h2>
                  {svc.shortDescription && <p className="mt-2 text-slate-600">{svc.shortDescription}</p>}

                  {svc.vehicleOptions.length > 0 && (
                    <div className="mt-5 rounded-xl border border-slate-200 bg-sand-50 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-navy-900 uppercase">
                        <Car className="h-4 w-4 text-ocean-600" aria-hidden="true" /> Available vehicles
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {svc.vehicleOptions.map((v) => (
                          <Link
                            key={v}
                            href={`/book?service=${encodeURIComponent(svc.slug)}&vehicle=${encodeURIComponent(v)}`}
                            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-navy-900 transition hover:border-navy-900"
                          >
                            {v}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {svc.highlights.length > 0 && (
                    <ul className="mt-5 space-y-2 text-sm text-slate-700">
                      {svc.highlights.slice(0, 4).map((h, i) => (
                        <li key={i} className="flex gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-6 flex flex-wrap gap-3 pt-2">
                    <Link href={`/book?service=${encodeURIComponent(svc.slug)}`} className="btn btn-gold flex-1 py-2.5 text-sm">
                      Book {svc.name} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link href={servicePublicPath(svc.slug)} className="btn btn-outline py-2.5 text-sm">
                      View details
                    </Link>
                  </div>
                </div>
              </article>
            ))}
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
