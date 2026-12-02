import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Clock, MapPin } from "lucide-react";
import type { FullPackage } from "@/lib/server/catalog";
import { PriceDisplay } from "@/components/site/price-display";
import { departureBase } from "@/components/site/site-utils";

export function packageHref(p: Pick<FullPackage, "kind" | "slug">) {
  return p.kind === "safari" ? `/safaris/${p.slug}` : `/tours/${p.slug}`;
}

/**
 * Package card. Shows (Zanzibar brief A): Tour Name, Image, Short Description, Duration,
 * Price (USD, per person) and a Book Now button. Unavailable packages stay visible without booking.
 */
export function PackageCard({
  pkg,
  linkBase,
  priority = false,
  headingLevel = "h3",
}: {
  pkg: FullPackage;
  linkBase?: string;
  priority?: boolean;
  headingLevel?: "h2" | "h3";
}) {
  const href = linkBase ? `${linkBase}/${pkg.id}` : packageHref(pkg);
  const unavailable = pkg.status === "unavailable";
  const badge = pkg.categories[0]?.name;
  const from = pkg.kind === "safari" ? departureBase(pkg.departurePoint) : null;
  const Heading = headingLevel;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-navy-900/10">
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden bg-navy-50" tabIndex={-1} aria-hidden="true">
        {pkg.primaryImage && (
          <Image
            src={pkg.primaryImage}
            alt=""
            fill
            priority={priority}
            sizes="(min-width: 1280px) 400px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className={`object-cover transition duration-700 group-hover:scale-105 ${unavailable ? "grayscale-[60%]" : ""}`}
          />
        )}
        <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-navy-950/50 to-transparent" />
        {badge && (
          <span className="absolute top-3 left-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-navy-900 shadow-sm">
            {badge}
          </span>
        )}
        {unavailable && (
          <span className="absolute top-3 right-3 rounded-full bg-slate-900/85 px-3 py-1 text-[11px] font-semibold text-white">
            Currently unavailable
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
          {pkg.durationLabel && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-ocean-600" aria-hidden="true" />
              <span className="sr-only">Duration:</span> {shortDuration(pkg.durationLabel)}
            </span>
          )}
          {from && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-ocean-600" aria-hidden="true" /> From {from}
            </span>
          )}
        </div>
        <Heading className="mt-2 text-lg leading-snug font-bold text-navy-900">
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-hover:text-navy-700">
            {pkg.name}
          </Link>
        </Heading>
        {pkg.shortDescription && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">{pkg.shortDescription}</p>}
        <div className="mt-auto pt-5">
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
            <PriceDisplay options={pkg.priceOptions} kind={pkg.kind} compact />
            {unavailable ? (
              <Link href={href} className="btn btn-outline relative z-10 ml-auto shrink-0">
                Details
              </Link>
            ) : (
              <Link
                href={`/book?package=${encodeURIComponent(pkg.slug)}`}
                className="btn btn-gold relative z-10 ml-auto shrink-0"
                aria-label={`Book ${pkg.name}`}
              >
                Book Now <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/** "Half day (about 4–5 hours including transfers)" → keep it short on cards. */
function shortDuration(label: string): string {
  return label.length > 34 ? label.replace(/\s*\(.*\)\s*$/, "") || label : label;
}
