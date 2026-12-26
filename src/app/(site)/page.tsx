import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Car, MapPin } from "lucide-react";
import { getDisplayPrices, formatMoney } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import { servicePublicPath } from "@/lib/cms";
import type { FullPackage } from "@/lib/server/catalog";
import { PackageCard } from "@/components/site/package-card";
import { SectionHeading } from "@/components/site/section-heading";
import { HeroVideo } from "@/components/site/hero-video";
import { HOME_CLIPS } from "@/components/site/hero-clips";
import { JsonLd } from "@/components/site/json-ld";
import { RichText } from "@/components/site/rich-text";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getSettingsCached, getSitePageCached, groupByCategory, listCategoriesCached, listPackagesCached, listServicesCached } from "@/components/site/data";
import { absoluteUrl } from "@/components/site/site-utils";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("home");
  const title = override?.metaTitle || "WiseAfrica Travel & Tours | Zanzibar Tours & Tanzania Safaris";
  const description =
    override?.metaDescription ||
    "Zanzibar day tours, airport transfers, car hire and Tanzania safaris from our office in Stone Town. Shared and private tours, with clear prices in USD.";
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description,
      url: "/",
      type: "website",
      images: [override?.ogImageUrl || override?.heroImageUrl || "/images/site/stone-town-dhow.webp"],
    },
  };
}

function lowestPerPerson(pkgs: FullPackage[]): { amount: number; currency: string } | null {
  let best: { amount: number; currency: string } | null = null;
  for (const p of pkgs) {
    if (p.status !== "published") continue;
    const s = getDisplayPrices(p.priceOptions).shared;
    if (s && !s.priceOnRequest && s.amount !== null && s.basisText === "per person" && (!best || s.amount < best.amount)) {
      best = { amount: s.amount, currency: s.currency };
    }
  }
  return best;
}


export default async function HomePage() {
  const [categories, tours, safaris, servicesList, settings, override] = await Promise.all([
    listCategoriesCached("zanzibar_tour"),
    listPackagesCached("zanzibar_tour"),
    listPackagesCached("safari"),
    listServicesCached(),
    getSettingsCached(),
    getSitePageCached("home"),
  ]);
  const groups = groupByCategory(categories, tours);
  const featuredTours = pickFeatured(tours, 6);
  const featuredSafaris = pickFeatured(safaris, 4);
  const featuredServices = servicesList.filter((s) => s.featured);
  const homeServices = featuredServices.length ? featuredServices : servicesList;
  const wa = whatsappLink(settings.whatsapp, "Hello WiseAfrica, I'd like help planning my trip.");

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "TravelAgency",
          name: settings.companyName,
          url: absoluteUrl("/"),
          logo: absoluteUrl("/brand/logo-mark.png"),
          description: "Zanzibar tours and Tanzania safaris.",
          areaServed: ["Zanzibar", "Tanzania"],
          address: { "@type": "PostalAddress", streetAddress: "Old Custom House, Mizingani Road", addressLocality: "Stone Town, Zanzibar", postalCode: "71101", addressCountry: "TZ" },
          ...(settings.email ? { email: settings.email } : {}),
          ...(settings.phone ? { telephone: settings.phone } : {}),
          sameAs: Object.values(settings.socials ?? {}).filter(Boolean),
        }}
      />

      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-navy-950 text-white">
        <HeroVideo clips={HOME_CLIPS} />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950/90 via-navy-950/55 to-navy-950/10" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-t from-navy-950/60 to-transparent" />
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8 lg:py-36">
          <p className="text-sm font-semibold tracking-wide text-gold-400">Stone Town, Zanzibar</p>
          <h1 className="mt-3 max-w-3xl text-4xl leading-[1.05] font-extrabold text-balance sm:text-6xl">
            {override?.heading || "Zanzibar day tours and Tanzania safaris"}
          </h1>
          <p className="mt-5 max-w-xl text-lg text-navy-100">
            {override?.excerpt ||
              "Boat trips, Stone Town walks and spice farms on the island. Safaris to Mikumi, Nyerere, Ngorongoro and the Serengeti. Prices are listed up front, and we confirm the final price before you pay."}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/zanzibar-tours" className="btn btn-gold px-6 py-3 text-base">
              Zanzibar Tours <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/safaris" className="btn border border-white/40 bg-white/10 px-6 py-3 text-base text-white backdrop-blur hover:bg-white/20">
              Tanzania Safaris
            </Link>
          </div>
          {settings.address && (
            <p className="mt-10 flex items-center gap-2 text-sm text-navy-100">
              <MapPin className="h-4 w-4 shrink-0 text-gold-400" aria-hidden="true" />
              {settings.mapUrl ? (
                <a href={settings.mapUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                  {settings.address}
                </a>
              ) : (
                settings.address
              )}
            </p>
          )}
        </div>
      </section>

      {/* Zanzibar categories */}
      <section aria-label="Zanzibar tour categories" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            title="Zanzibar tours"
            description={`${tours.length} tours in six groups. Prices are per person in USD.`}
          />
          <Link href="/zanzibar-tours" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-navy-600">
            All Zanzibar tours <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map(({ category, packages }) => {
            const img = category.imageUrl ?? packages[0]?.primaryImage ?? "/images/site/zanzibar.webp";
            const low = lowestPerPerson(packages);
            return (
              <li key={category.id}>
                <Link
                  href={`/zanzibar-tours/${category.slug}`}
                  className="group relative flex aspect-[16/10] overflow-hidden rounded-2xl bg-navy-900 text-white shadow-sm focus-visible:outline-4 focus-visible:outline-gold-500"
                >
                  <Image
                    src={img}
                    alt={category.imageAlt || category.name}
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover opacity-80 transition duration-500 group-hover:opacity-70"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/30 to-transparent" />
                  <span className="relative mt-auto flex w-full items-end justify-between gap-3 p-5">
                    <span>
                      <span className="block text-xl font-bold">{category.name}</span>
                      <span className="mt-1 block text-sm text-navy-100">
                        {packages.length} tour{packages.length === 1 ? "" : "s"}
                        {low ? ` · from ${formatMoney(low.amount, low.currency)} per person` : ""}
                      </span>
                    </span>
                    {/* The whole card is the link; this is its visible call to action */}
                    <span className="btn btn-gold shrink-0 px-4 py-2 text-sm shadow-md transition group-hover:brightness-105">
                      View &amp; Book <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Featured Zanzibar tours */}
      {featuredTours.length > 0 && (
        <section aria-labelledby="featured-tours" className="bg-sand-50 py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <h2 id="featured-tours" className="text-3xl font-bold text-navy-900 sm:text-4xl">
                  Popular day tours
                </h2>
                <p className="mt-3 text-slate-600">Shared-tour prices per person. Ask us for a private tour quote.</p>
              </div>
              <Link href="/zanzibar-tours" className="btn btn-primary self-start sm:self-auto">
                View all tours
              </Link>
            </div>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featuredTours.map((p) => (
                <PackageCard key={p.id} pkg={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured safaris */}
      {featuredSafaris.length > 0 && (
        <section aria-labelledby="featured-safaris" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <h2 id="featured-safaris" className="text-3xl font-bold text-navy-900 sm:text-4xl">
                Safaris
              </h2>
              <p className="mt-3 text-slate-600">
                By road from Arusha or Dar es Salaam, or a short flight from Zanzibar. Prices are starting prices for two or
                more guests sharing.
              </p>
            </div>
            <Link href="/safaris" className="btn btn-primary self-start sm:self-auto">
              View all safaris
            </Link>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featuredSafaris.map((p) => (
              <PackageCard key={p.id} pkg={p} />
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            {[
              ["fly-in-safaris-from-zanzibar", "Fly-in from Zanzibar"],
              ["northern-circuit-packages", "Northern Circuit"],
              ["southern-circuit-packages", "Southern Circuit"],
              ["western-circuit-packages", "Western Circuit"],
              ["safari-packages-from-dar-es-salaam", "From Dar es Salaam"],
            ].map(([slug, label]) => (
              <Link
                key={slug}
                href={`/safaris/category/${slug}`}
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-navy-900 hover:text-navy-900"
              >
                {label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Featured services (Transfer & Car Hire) */}
      {homeServices.length > 0 && (
        <section aria-labelledby="home-services" className="bg-sand-50 py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <h2 id="home-services" className="text-3xl font-bold text-navy-900 sm:text-4xl">
                  Transfers &amp; Car Hire
                </h2>
                <p className="mt-3 text-slate-600">
                  Private airport, hotel and destination transfers plus comfortable vehicles for hire in Zanzibar.
                </p>
              </div>
              <Link href="/services" className="btn btn-primary self-start sm:self-auto">
                All services
              </Link>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {homeServices.map((svc) => (
                <article
                  key={svc.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-xl font-bold text-navy-900">
                          <Link href={servicePublicPath(svc.slug)} className="hover:text-ocean-600">
                            {svc.name}
                          </Link>
                        </h3>
                        {svc.shortDescription && <p className="mt-1.5 text-sm text-slate-600">{svc.shortDescription}</p>}
                      </div>
                      <div className="shrink-0 rounded-xl bg-navy-900 px-3.5 py-2 text-right text-white">
                        <div className="text-lg font-extrabold text-gold-400">
                          {svc.priceAmount ? formatMoney(svc.priceAmount, svc.currency) : "On request"}
                        </div>
                        {svc.priceAmount && <div className="text-[11px] text-navy-100">{svc.priceUnit}</div>}
                      </div>
                    </div>
                    {svc.vehicleOptions.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Car className="h-3.5 w-3.5 text-ocean-600" aria-hidden="true" /> Vehicles:
                        </span>
                        {svc.vehicleOptions.map((v) => (
                          <span key={v} className="rounded-full bg-sand-100 px-2.5 py-0.5 text-xs font-medium text-navy-900">
                            {v}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href={`/book?service=${encodeURIComponent(svc.slug)}`} className="btn btn-gold text-sm">
                      Book {svc.name} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link href={servicePublicPath(svc.slug)} className="btn btn-outline text-sm">
                      Details
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {override?.body && (
        <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
          <RichText content={override.body} />
        </section>
      )}

      {/* About, in three facts */}
      <section aria-labelledby="why" className="bg-navy-900 py-20 text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_2fr] lg:px-8">
          <h2 id="why" className="text-3xl font-bold sm:text-4xl">
            Who you&apos;re booking with
          </h2>
          <dl className="grid gap-8 sm:grid-cols-3">
            <div>
              <dt className="font-semibold text-gold-400">An office in Stone Town</dt>
              <dd className="mt-2 text-sm leading-relaxed text-navy-100">
                We&apos;re at the Old Custom House on Mizingani Road. Drop in, or message us on WhatsApp.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-gold-400">Prices before you book</dt>
              <dd className="mt-2 text-sm leading-relaxed text-navy-100">
                Every tour shows its price. For safaris we confirm the total for your dates and group before asking for
                payment.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-gold-400">Shared or private</dt>
              <dd className="mt-2 text-sm leading-relaxed text-navy-100">
                Join a shared tour, or ask for a private one with your own vehicle and guide.
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* How booking works */}
      <section aria-labelledby="how" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <SectionHeading title="How booking works" description="You don't pay anything until we've confirmed your price." />
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {[
            {
              title: "Send a request",
              text: "Pick a tour or safari, shared or private, a date and your group size. You get a booking reference straight away.",
            },
            {
              title: "We confirm the price",
              text: "We check availability, park and marine fees and transport, then send you the final price by email or WhatsApp.",
            },
            {
              title: "Pay online",
              text: `Pay by card or mobile money through a secure link. A ${settings.depositPercent}% deposit holds your booking.`,
            },
          ].map((s, i) => (
            <li key={s.title} className="border-t-2 border-navy-900 pt-5">
              <h3 className="text-lg font-bold text-navy-900">
                <span className="mr-2 text-ocean-600">{i + 1}.</span>
                {s.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* CTA band */}
      <section aria-labelledby="cta" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 rounded-2xl bg-sand-100 px-6 py-10 sm:px-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h2 id="cta" className="text-2xl font-bold text-navy-900 sm:text-3xl">
              Not sure which trip to choose?
            </h2>
            <p className="mt-2 text-slate-600">Send us your dates, group size and what you&apos;d like to see, and we&apos;ll suggest a plan.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp px-6 py-3 text-base text-white hover:brightness-110">
                <WhatsAppIcon className="h-5 w-5" /> WhatsApp us
              </a>
            )}
            <Link href="/book" className="btn btn-primary px-6 py-3 text-base">
              Request a booking
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function pickFeatured(pkgs: FullPackage[], n: number): FullPackage[] {
  const published = pkgs.filter((p) => p.status === "published");
  const featured = published.filter((p) => p.featured);
  return [...featured, ...published.filter((p) => !p.featured)].slice(0, n);
}
