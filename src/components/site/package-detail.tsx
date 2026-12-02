import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Backpack,
  Bus,
  CalendarRange,
  Check,
  Clock,
  Hotel,
  Info,
  MapPin,
  Navigation,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type { FullPackage } from "@/lib/server/catalog";
import type { SiteSettings } from "@/lib/server/common";
import { isPricedOption, toNumber } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import { PriceDisplay } from "@/components/site/price-display";
import { PackageCard, packageHref } from "@/components/site/package-card";
import { Breadcrumbs, type Crumb } from "@/components/site/page-hero";
import { JsonLd } from "@/components/site/json-ld";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { absoluteUrl, truncate } from "@/components/site/site-utils";

export function PackageDetail({
  pkg,
  related,
  settings,
  crumbs,
}: {
  pkg: FullPackage;
  related: FullPackage[];
  settings: SiteSettings;
  crumbs: Crumb[];
}) {
  const unavailable = pkg.status === "unavailable";
  const isSafari = pkg.kind === "safari";
  const noun = isSafari ? "safari" : "tour";
  const images = orderedImages(pkg);
  const wa = whatsappLink(settings.whatsapp, `Hello WiseAfrica, I have a question about "${pkg.name}".`);
  const paragraphs = (pkg.description ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const facts: { icon: React.ElementType; label: string; value: string }[] = [];
  if (pkg.durationLabel) facts.push({ icon: Clock, label: "Duration", value: pkg.durationLabel });
  if (pkg.destination) facts.push({ icon: MapPin, label: isSafari ? "Park / destination" : "Destination", value: pkg.destination });
  if (pkg.departurePoint) facts.push({ icon: Navigation, label: "Departure", value: pkg.departurePoint });
  if (pkg.pickup) facts.push({ icon: MapPin, label: "Pickup", value: pkg.pickup });
  if (pkg.transport || pkg.transportIncluded !== null)
    facts.push({
      icon: Bus,
      label: "Transport",
      value: [
        pkg.transport,
        pkg.transportIncluded === true ? "Included" : pkg.transportIncluded === false ? "Not included" : null,
      ]
        .filter(Boolean)
        .join(" — "),
    });
  if (pkg.accommodation) facts.push({ icon: Hotel, label: "Accommodation", value: pkg.accommodation });
  if (pkg.bestTime) facts.push({ icon: Sun, label: "Best time to go", value: pkg.bestTime });

  return (
    <>
      <JsonLd data={jsonLd(pkg, images, crumbs)} />
      <div className="border-b border-slate-200 bg-sand-50">
        <div className="mx-auto max-w-7xl px-4 pt-6 pb-8 sm:px-6 lg:px-8">
          <Breadcrumbs crumbs={crumbs} light={false} />
          <div className="mt-5 flex flex-wrap gap-2">
            {pkg.categories.map((c) => (
              <Link
                key={c.id}
                href={c.kind === "safari" ? `/safaris?category=${c.slug}` : `/zanzibar-tours/${c.slug}`}
                className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy-800 ring-1 ring-slate-200 hover:ring-navy-600"
              >
                {c.name}
              </Link>
            ))}
            {unavailable && (
              <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">Currently unavailable</span>
            )}
          </div>
          <h1 className="mt-3 max-w-4xl text-3xl leading-tight font-extrabold text-navy-900 text-balance sm:text-4xl lg:text-5xl">
            {pkg.name}
          </h1>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
            {pkg.durationLabel && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-ocean-600" aria-hidden="true" /> {pkg.durationLabel}
              </span>
            )}
            {pkg.destination && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-ocean-600" aria-hidden="true" /> {pkg.destination}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Gallery images={images} name={pkg.name} />

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-12">
            <section aria-labelledby="overview">
              <h2 id="overview" className="text-2xl font-bold text-navy-900">Overview</h2>
              {pkg.shortDescription && <p className="mt-4 text-lg leading-relaxed text-slate-700">{pkg.shortDescription}</p>}
              {paragraphs.map((p, i) => (
                <p key={i} className="mt-4 leading-relaxed text-slate-600">
                  {p}
                </p>
              ))}
            </section>

            {facts.length > 0 && (
              <section aria-labelledby="details">
                <h2 id="details" className="text-2xl font-bold text-navy-900">Trip details</h2>
                <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                  {facts.map((f) => (
                    <div key={f.label} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
                      <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-ocean-600" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{f.label}</dt>
                        <dd className="mt-0.5 text-sm text-slate-800">{f.value}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {pkg.highlights.length > 0 && (
              <section aria-labelledby="highlights">
                <h2 id="highlights" className="text-2xl font-bold text-navy-900">Highlights</h2>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {pkg.highlights.map((h, i) => (
                    <li key={i} className="flex gap-3 text-slate-700">
                      <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {pkg.itinerary.length > 0 && (
              <section aria-labelledby="itinerary">
                <h2 id="itinerary" className="text-2xl font-bold text-navy-900">Day-by-day itinerary</h2>
                <ol className="mt-6 space-y-0">
                  {pkg.itinerary.map((d, i) => (
                    <li key={i} className="relative flex gap-4 pb-8 last:pb-0">
                      {i < pkg.itinerary.length - 1 && (
                        <span className="absolute top-10 bottom-0 left-5 w-px bg-slate-200" aria-hidden="true" />
                      )}
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-gold-500">
                        {d.day}
                      </span>
                      <div className="min-w-0 pt-1.5">
                        <h3 className="font-bold text-navy-900">
                          <span className="sr-only">Day {d.day}: </span>
                          {d.title}
                        </h3>
                        <p className="mt-1 leading-relaxed text-slate-600">{d.description}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {(pkg.inclusions.length > 0 || pkg.exclusions.length > 0) && (
              <section aria-labelledby="inclusions" className="grid gap-6 sm:grid-cols-2">
                <h2 id="inclusions" className="sr-only">What&apos;s included</h2>
                {pkg.inclusions.length > 0 && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5">
                    <h3 className="font-bold text-navy-900">Included</h3>
                    <ul className="mt-3 space-y-2">
                      {pkg.inclusions.map((t, i) => (
                        <li key={i} className="flex gap-2 text-sm text-slate-700">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {pkg.exclusions.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                    <h3 className="font-bold text-navy-900">Not included</h3>
                    <ul className="mt-3 space-y-2">
                      {pkg.exclusions.map((t, i) => (
                        <li key={i} className="flex gap-2 text-sm text-slate-700">
                          <X className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                          {t}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {pkg.whatToBring.length > 0 && (
              <section aria-labelledby="bring">
                <h2 id="bring" className="text-2xl font-bold text-navy-900">What to bring</h2>
                <ul className="mt-5 flex flex-wrap gap-2">
                  {pkg.whatToBring.map((t, i) => (
                    <li key={i} className="inline-flex items-center gap-1.5 rounded-full bg-ocean-100 px-3 py-1.5 text-sm text-ocean-600">
                      <Backpack className="h-3.5 w-3.5" aria-hidden="true" /> {t}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside aria-label={`Book this ${noun}`} className="order-first lg:order-none">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-navy-900/5 lg:sticky lg:top-28">
              <h2 className="text-lg font-bold text-navy-900">Prices</h2>
              <div className="mt-3">
                <PriceDisplay options={pkg.priceOptions} kind={pkg.kind} />
              </div>
              <p className="mt-4 flex gap-2 rounded-lg bg-gold-100/70 p-3 text-sm text-navy-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Indicative starting price — WiseAfrica confirms your final price before payment.</span>
              </p>
              {unavailable ? (
                <div className="mt-4">
                  <button type="button" disabled className="btn btn-outline w-full py-3">
                    Booking unavailable
                  </button>
                  <p className="mt-2 text-center text-sm text-slate-600">
                    Currently unavailable —{" "}
                    <Link href="/contact" className="font-semibold text-navy-800 underline underline-offset-2">
                      contact us
                    </Link>{" "}
                    for alternatives.
                  </p>
                </div>
              ) : (
                <Link
                  href={`/book?package=${encodeURIComponent(pkg.slug)}`}
                  className="btn btn-gold mt-4 w-full py-3 text-base"
                >
                  Book Now <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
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
              <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <li className="flex gap-2">
                  <CalendarRange className="h-4 w-4 shrink-0 text-ocean-600" aria-hidden="true" />
                  Send a request — no payment needed now.
                </li>
                <li className="flex gap-2">
                  <Check className="h-4 w-4 shrink-0 text-ocean-600" aria-hidden="true" />
                  {settings.depositPercent}% deposit by secure payment link once your price is confirmed.
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="mx-auto mt-20 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4">
            <h2 id="related" className="text-2xl font-bold text-navy-900 sm:text-3xl">
              You may also like
            </h2>
            <Link href={isSafari ? "/safaris" : "/zanzibar-tours"} className="hidden text-sm font-semibold text-navy-800 hover:underline sm:inline">
              View all {isSafari ? "safaris" : "Zanzibar tours"} →
            </Link>
          </div>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r) => (
              <PackageCard key={r.id} pkg={r} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function orderedImages(pkg: FullPackage) {
  const primary = pkg.images.find((i) => i.isPrimary) ?? pkg.images[0];
  return primary ? [primary, ...pkg.images.filter((i) => i.id !== primary.id)] : [];
}

function Gallery({ images, name }: { images: FullPackage["images"]; name: string }) {
  if (images.length === 0) return null;
  const [first, ...rest] = images;
  const extras = rest.slice(0, 4);
  return (
    <div className={`mt-6 grid gap-2 sm:gap-3 ${extras.length ? "grid-cols-2 sm:grid-cols-4 sm:grid-rows-2" : ""}`}>
      <div
        className={`relative overflow-hidden rounded-2xl bg-navy-50 ${
          extras.length ? "col-span-2 aspect-[16/10] sm:row-span-2 sm:aspect-auto sm:min-h-[420px]" : "aspect-[21/9]"
        }`}
      >
        <Image src={first.url} alt={first.alt || name} fill priority sizes="(min-width: 1280px) 640px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
      </div>
      {extras.map((img, i) => (
        <div
          key={img.id}
          className={`relative aspect-[4/3] overflow-hidden rounded-2xl bg-navy-50 sm:aspect-auto ${
            extras.length <= 2 ? "sm:col-span-2" : extras.length === 3 && i === 2 ? "sm:col-span-2" : ""
          }`}
        >
          <Image src={img.url} alt={img.alt || `${name} — photo ${i + 2}`} fill sizes="(min-width: 1280px) 320px, (min-width: 640px) 25vw, 50vw" className="object-cover" />
        </div>
      ))}
    </div>
  );
}

function jsonLd(pkg: FullPackage, images: FullPackage["images"], crumbs: Crumb[]) {
  const url = absoluteUrl(packageHref(pkg));
  const offers = pkg.priceOptions
    .filter((o) => isPricedOption(o))
    .map((o) => ({
      "@type": "Offer",
      name: `${o.bookingType === "shared" ? "Shared" : "Private"} ${pkg.kind === "safari" ? "safari" : "tour"}${
        o.priceBasis === "per_group" ? " (price for the group)" : " (per person)"
      }`,
      price: toNumber(o.priceAmount)!.toFixed(2),
      priceCurrency: o.currency,
      availability: pkg.status === "published" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url,
      ...(o.validTo ? { priceValidUntil: o.validTo } : {}),
      ...(o.minimumGuests > 1
        ? { eligibleQuantity: { "@type": "QuantitativeValue", minValue: o.minimumGuests, unitText: "guests" } }
        : {}),
    }));
  return [
    {
      "@context": "https://schema.org",
      "@type": "TouristTrip",
      name: pkg.name,
      description: truncate(pkg.shortDescription || pkg.description, 300),
      url,
      image: images.map((i) => absoluteUrl(i.url)),
      touristType: pkg.categories.map((c) => c.name),
      ...(pkg.destination ? { itinerary: { "@type": "Place", name: pkg.destination } } : {}),
      provider: { "@type": "TravelAgency", name: "WiseAfrica Travel & Tours", url: absoluteUrl("/") },
      ...(offers.length ? { offers } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [{ href: "/", label: "Home" }, ...crumbs].map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.label,
        ...(c.href ? { item: absoluteUrl(c.href) } : { item: url }),
      })),
    },
  ];
}
