import Link from "next/link";
import Image from "next/image";
import { Clock, MapPin } from "lucide-react";
import type { FullPackage } from "@/lib/server/catalog";
import { PriceDisplay } from "@/components/site/price-display";

export function packageHref(p: Pick<FullPackage, "kind" | "slug">) {
  return p.kind === "safari" ? `/safaris/${p.slug}` : `/tours/${p.slug}`;
}

export function PackageCard({ pkg, linkBase }: { pkg: FullPackage; linkBase?: string }) {
  const href = linkBase ? `${linkBase}/${pkg.id}` : packageHref(pkg);
  const unavailable = pkg.status === "unavailable";
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden bg-slate-100">
        {pkg.primaryImage && (
          <Image
            src={pkg.primaryImage}
            alt={pkg.images[0]?.alt ?? pkg.name}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition duration-500 group-hover:scale-105"
          />
        )}
        {unavailable && (
          <span className="absolute top-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700">
            Currently unavailable
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold text-navy-900">
          <Link href={href} className="hover:underline">
            {pkg.name}
          </Link>
        </h3>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          {pkg.durationLabel && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {pkg.durationLabel}
            </span>
          )}
          {pkg.kind === "safari" && pkg.departurePoint && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> From {pkg.departurePoint}
            </span>
          )}
        </div>
        {pkg.shortDescription && <p className="mt-3 line-clamp-3 text-sm text-slate-600">{pkg.shortDescription}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <PriceDisplay options={pkg.priceOptions} compact />
          {unavailable ? (
            <Link href={href} className="btn btn-outline">Details</Link>
          ) : (
            <Link href={`/book?package=${pkg.slug}`} className="btn btn-gold">Book Now</Link>
          )}
        </div>
      </div>
    </article>
  );
}
