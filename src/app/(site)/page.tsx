import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CreditCard,
  Handshake,
  Leaf,
  MapPinned,
  MessageSquareText,
  Route,
  ShieldCheck,
} from "lucide-react";
import { getDisplayPrices, formatMoney } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import type { FullPackage } from "@/lib/server/catalog";
import { PackageCard } from "@/components/site/package-card";
import { SectionHeading } from "@/components/site/section-heading";
import { JsonLd } from "@/components/site/json-ld";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getSettingsCached, groupByCategory, listCategoriesCached, listPackagesCached } from "@/components/site/data";
import { absoluteUrl } from "@/components/site/site-utils";

export const metadata: Metadata = {
  title: { absolute: "WiseAfrica Travel & Tours | Zanzibar Tours & Tanzania Safaris" },
  description:
    "Zanzibar day tours, ocean trips and Tanzania national-park safaris arranged by a locally owned team based in Zanzibar and Arusha. Shared and private options with clear USD prices.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "WiseAfrica Travel & Tours — Zanzibar Tours & Tanzania Safaris",
    description: "Zanzibar day tours, ocean trips and Tanzania safaris with clear prices. Request a booking — we confirm your final price before payment.",
    url: "/",
    type: "website",
    images: ["/images/legacy/carousel-3.jpg"],
  },
};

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

const WHY = [
  {
    icon: MapPinned,
    title: "Local expertise",
    text: "A locally owned Tanzanian team based in Zanzibar and Arusha — we know the islands, the tides and the parks.",
  },
  {
    icon: Route,
    title: "Tailor-made trips",
    text: "From a half-day sandbank trip to a multi-day safari, we shape the plan around your dates, group and budget.",
  },
  {
    icon: Handshake,
    title: "We handle the details",
    text: "Airport transfers, accommodation, permits and private guides — arranged for you in one booking.",
  },
  {
    icon: Leaf,
    title: "Responsible tourism",
    text: "We support local communities and favour eco-friendly ways to travel.",
  },
  {
    icon: BadgeCheck,
    title: "Clear, honest prices",
    text: "Shared and private prices are shown separately in USD, and we confirm your final price before you pay.",
  },
  {
    icon: MessageSquareText,
    title: "Fast communication",
    text: "Questions before or during your trip? Reach us quickly by WhatsApp or email.",
  },
];

export default async function HomePage() {
  const [categories, tours, safaris, settings] = await Promise.all([
    listCategoriesCached("zanzibar_tour"),
    listPackagesCached("zanzibar_tour"),
    listPackagesCached("safari"),
    getSettingsCached(),
  ]);
  const groups = groupByCategory(categories, tours);
  const featuredTours = pickFeatured(tours, 6);
  const featuredSafaris = pickFeatured(safaris, 4);
  const wa = whatsappLink(settings.whatsapp, "Hello WiseAfrica, I'd like help planning my trip.");

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "TravelAgency",
          name: settings.companyName,
          url: absoluteUrl("/"),
          logo: absoluteUrl("/brand/logo.png"),
          description: "Zanzibar tours and Tanzania safaris.",
          areaServed: ["Zanzibar", "Tanzania"],
          address: { "@type": "PostalAddress", addressLocality: "Zanzibar", addressCountry: "TZ" },
          ...(settings.email ? { email: settings.email } : {}),
          ...(settings.phone ? { telephone: settings.phone } : {}),
          sameAs: Object.values(settings.socials ?? {}).filter(Boolean),
        }}
      />

      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-navy-950 text-white">
        <Image
          src="/images/legacy/carousel-3.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover opacity-60"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950/95 via-navy-900/70 to-navy-900/10" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-t from-navy-950/60 to-transparent" />
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8 lg:py-36">
          <p className="font-script text-2xl text-gold-400 sm:text-3xl">Karibu sana</p>
          <h1 className="mt-2 max-w-3xl text-4xl leading-[1.05] font-extrabold text-balance sm:text-6xl">
            Zanzibar tours &amp; Tanzania safaris, arranged by a local team
          </h1>
          <p className="mt-5 max-w-xl text-lg text-navy-100">
            Sandbanks, reefs and spice farms by day; the Serengeti, Ngorongoro and Nyerere beyond. Choose shared or private,
            see clear USD prices, and we confirm everything before you pay.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/zanzibar-tours" className="btn btn-gold px-6 py-3 text-base">
              Zanzibar Tours <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/safaris" className="btn border border-white/40 bg-white/10 px-6 py-3 text-base text-white backdrop-blur hover:bg-white/20">
              Tanzania Safaris
            </Link>
          </div>
          <dl className="mt-12 grid max-w-xl grid-cols-3 gap-4 border-t border-white/15 pt-6 text-sm">
            <div>
              <dt className="text-navy-100">Zanzibar tours</dt>
              <dd className="font-display text-2xl font-bold text-white">{tours.length}</dd>
            </div>
            <div>
              <dt className="text-navy-100">Safaris</dt>
              <dd className="font-display text-2xl font-bold text-white">{safaris.length}</dd>
            </div>
            <div>
              <dt className="text-navy-100">Based in</dt>
              <dd className="font-display text-lg leading-8 font-bold text-white">Zanzibar &amp; Arusha</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Zanzibar categories */}
      <section aria-label="Zanzibar tour categories" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <SectionHeading
            eyebrow="Explore the island"
            title="Zanzibar tours by category"
            description="Six ways to experience Zanzibar — pick a theme and compare tours side by side."
          />
          <Link href="/zanzibar-tours" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-800 hover:text-navy-600">
            All Zanzibar tours <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map(({ category, packages }) => {
            const img = category.imageUrl ?? packages[0]?.primaryImage ?? "/images/legacy/packages-1.jpg";
            const low = lowestPerPerson(packages);
            return (
              <li key={category.id}>
                <Link
                  href={`/zanzibar-tours/${category.slug}`}
                  className="group relative flex aspect-[16/10] overflow-hidden rounded-2xl bg-navy-900 text-white shadow-sm focus-visible:outline-4 focus-visible:outline-gold-500"
                >
                  <Image
                    src={img}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover opacity-80 transition duration-700 group-hover:scale-105 group-hover:opacity-70"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/30 to-transparent" />
                  <span className="relative mt-auto flex w-full items-end justify-between gap-3 p-5">
                    <span>
                      <span className="block text-xl font-bold">{category.name}</span>
                      <span className="mt-1 block text-sm text-navy-100">
                        {packages.length} tour{packages.length === 1 ? "" : "s"}
                        {low ? ` · from ${formatMoney(low.amount, low.currency)} pp` : ""}
                      </span>
                    </span>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-500 text-navy-900 transition group-hover:translate-x-1">
                      <ArrowRight className="h-5 w-5" aria-hidden="true" />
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
                <p className="font-script text-2xl text-ocean-600">Popular in Zanzibar</p>
                <h2 id="featured-tours" className="mt-1 text-3xl font-bold text-navy-900 sm:text-4xl">
                  Featured Zanzibar tours
                </h2>
                <p className="mt-3 text-slate-600">Prices in USD per person for shared tours. Private tours on request.</p>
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
              <p className="font-script text-2xl text-ocean-600">Beyond the island</p>
              <h2 id="featured-safaris" className="mt-1 text-3xl font-bold text-navy-900 sm:text-4xl">
                Featured Tanzania safaris
              </h2>
              <p className="mt-3 text-slate-600">
                Road safaris from Arusha and Dar es Salaam, or fly in straight from Zanzibar.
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

      {/* Why WiseAfrica */}
      <section aria-labelledby="why" className="relative overflow-hidden bg-navy-900 py-20 text-white">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-ocean-500/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="font-script text-2xl text-gold-400">Travel wisely</p>
            <h2 id="why" className="mt-1 text-3xl font-bold sm:text-4xl">
              Why travel with WiseAfrica
            </h2>
            <p className="mt-3 text-navy-100">
              Meaningful, memorable African travel built on trust, transparency and local knowledge.
            </p>
          </div>
          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {WHY.map((w) => (
              <li key={w.title} className="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:bg-white/10">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500 text-navy-900">
                  <w.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-bold">{w.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-navy-100">{w.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How booking works */}
      <section aria-label="How booking works" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <SectionHeading
          center
          eyebrow="Simple and secure"
          title="How booking works"
          description="No payment until your price is confirmed."
        />
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: MessageSquareText,
              title: "Send a request",
              text: "Choose a tour or safari, shared or private, your date and group size. You get a booking reference straight away.",
            },
            {
              icon: ShieldCheck,
              title: "We confirm your final price",
              text: "Our team checks availability, fees and transport, then confirms the final price by email or WhatsApp.",
            },
            {
              icon: CreditCard,
              title: "Pay securely",
              text: `Pay through a secure online payment link (card or mobile money). A ${settings.depositPercent}% deposit secures your booking.`,
            },
          ].map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="absolute top-5 right-6 font-display text-5xl font-extrabold text-navy-50" aria-hidden="true">
                {i + 1}
              </span>
              <span className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-ocean-100 text-ocean-600">
                <s.icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="relative mt-4 text-lg font-bold text-navy-900">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
              </h3>
              <p className="relative mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* CTA band */}
      <section aria-labelledby="cta" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-ocean-600 via-navy-800 to-navy-900 px-6 py-12 text-white sm:px-12 sm:py-16">
          <Image src="/images/legacy/packages-1.jpg" alt="" fill sizes="(min-width: 1280px) 1216px, 100vw" className="-z-10 object-cover opacity-20 mix-blend-overlay" />
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <h2 id="cta" className="text-3xl font-bold sm:text-4xl">
                Not sure which trip to choose?
              </h2>
              <p className="mt-3 text-lg text-navy-100">
                Tell us your dates, group and interests — we&apos;ll suggest the right tours or a safari that fits.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              {wa && (
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn bg-whatsapp px-6 py-3 text-base text-white hover:brightness-110">
                  <WhatsAppIcon className="h-5 w-5" /> Chat on WhatsApp
                </a>
              )}
              <Link href="/book" className="btn btn-gold px-6 py-3 text-base">
                Request a booking
              </Link>
            </div>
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
