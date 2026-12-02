import Image from "next/image";
import { Bus, CalendarDays, Check, Clock, Hotel, MapPin, X } from "lucide-react";
import type { FullPackage } from "@/lib/server/catalog";
import { PriceDisplay } from "@/components/site/price-display";

/**
 * Package detail layout used by the admin preview. Mirrors the public detail page
 * (same site components and PriceDisplay rules). Booking links are disabled in preview.
 */
export function PackageDetailView({ pkg, bookingTerms }: { pkg: FullPackage; bookingTerms?: string }) {
  const hero = pkg.images.find((i) => i.isPrimary) ?? pkg.images[0];
  const gallery = pkg.images.filter((i) => i.id !== hero?.id);
  const isSafari = pkg.kind === "safari";
  const unavailable = pkg.status === "unavailable";

  return (
    <article>
      <div className="relative h-[42vh] min-h-72 bg-navy-900">
        {hero && <Image src={hero.url} alt={hero.alt ?? pkg.name} fill priority sizes="100vw" className="object-cover opacity-80" />}
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/80 via-navy-950/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <p className="font-script text-2xl text-gold-400">{isSafari ? "Tanzania safari" : "Zanzibar tour"}</p>
          <h1 className="mt-1 text-3xl font-bold text-white sm:text-5xl">{pkg.name}</h1>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/90">
            {pkg.destination && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" /> {pkg.destination}
              </span>
            )}
            {pkg.durationLabel && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-4 w-4" /> {pkg.durationLabel}
              </span>
            )}
            {pkg.categories.length > 0 && <span>{pkg.categories.map((c) => c.name).join(" · ")}</span>}
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:px-8">
        <div className="min-w-0 space-y-10">
          {pkg.shortDescription && <p className="text-lg text-slate-700">{pkg.shortDescription}</p>}

          {pkg.highlights.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-navy-900">Highlights</h2>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {pkg.highlights.map((h, i) => (
                  <li key={i} className="flex gap-2 text-slate-700">
                    <Check className="mt-0.5 h-5 w-5 shrink-0 text-ocean-600" /> {h}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {pkg.description && (
            <section>
              <h2 className="text-2xl font-bold text-navy-900">Overview</h2>
              <div className="mt-3 space-y-3 whitespace-pre-line text-slate-700">{pkg.description}</div>
            </section>
          )}

          {pkg.itinerary.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold text-navy-900">Itinerary</h2>
              <ol className="mt-4 space-y-4 border-l-2 border-ocean-100 pl-6">
                {pkg.itinerary.map((d, i) => (
                  <li key={i} className="relative">
                    <span className="absolute top-0.5 -left-[33px] flex h-4 w-4 items-center justify-center rounded-full bg-ocean-600 ring-4 ring-white" />
                    <h3 className="font-semibold text-navy-900">
                      Day {d.day}
                      {d.title ? `: ${d.title}` : ""}
                    </h3>
                    {d.description && <p className="mt-1 whitespace-pre-line text-slate-600">{d.description}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {(pkg.inclusions.length > 0 || pkg.exclusions.length > 0) && (
            <section className="grid gap-6 sm:grid-cols-2">
              <div>
                <h2 className="text-xl font-bold text-navy-900">Included</h2>
                <ul className="mt-3 space-y-2">
                  {pkg.inclusions.map((t, i) => (
                    <li key={i} className="flex gap-2 text-slate-700">
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="text-xl font-bold text-navy-900">Not included</h2>
                <ul className="mt-3 space-y-2">
                  {pkg.exclusions.map((t, i) => (
                    <li key={i} className="flex gap-2 text-slate-700">
                      <X className="mt-0.5 h-5 w-5 shrink-0 text-red-500" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {pkg.whatToBring.length > 0 && (
            <section>
              <h2 className="text-xl font-bold text-navy-900">What to bring</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {pkg.whatToBring.map((t, i) => (
                  <li key={i} className="rounded-full bg-sand-100 px-3 py-1 text-sm text-slate-700">
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {gallery.length > 0 && (
            <section>
              <h2 className="text-xl font-bold text-navy-900">Gallery</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {gallery.map((im) => (
                  <div key={im.id} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100">
                    <Image src={im.url} alt={im.alt ?? pkg.name} fill sizes="(min-width: 640px) 30vw, 50vw" className="object-cover" />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-slate-200 bg-sand-50 p-5">
            <h2 className="text-lg font-bold text-navy-900">Prices</h2>
            <div className="mt-3">
              <PriceDisplay options={pkg.priceOptions} />
            </div>
            {unavailable ? (
              <p className="mt-4 rounded-lg bg-white p-3 text-sm text-slate-600">This tour is currently unavailable for booking.</p>
            ) : (
              <span
                aria-disabled="true"
                title="Booking is disabled in preview"
                className="btn btn-gold mt-4 w-full cursor-not-allowed opacity-80"
              >
                Book Now
              </span>
            )}
            {bookingTerms && <p className="mt-3 text-xs text-slate-500">{bookingTerms}</p>}
          </div>
          <dl className="space-y-3 rounded-2xl border border-slate-200 p-5 text-sm">
            {pkg.departurePoint && <Fact icon={<MapPin className="h-4 w-4" />} label="Departure" value={pkg.departurePoint} />}
            {pkg.durationLabel && <Fact icon={<Clock className="h-4 w-4" />} label="Duration" value={pkg.durationLabel} />}
            {(pkg.transport || pkg.transportIncluded != null) && (
              <Fact
                icon={<Bus className="h-4 w-4" />}
                label="Transport"
                value={[pkg.transport, pkg.transportIncluded === true ? "Included" : pkg.transportIncluded === false ? "Not included" : null]
                  .filter(Boolean)
                  .join(" — ")}
              />
            )}
            {pkg.accommodation && <Fact icon={<Hotel className="h-4 w-4" />} label="Accommodation" value={pkg.accommodation} />}
            {pkg.pickup && <Fact icon={<MapPin className="h-4 w-4" />} label="Pickup" value={pkg.pickup} />}
            {pkg.bestTime && <Fact icon={<CalendarDays className="h-4 w-4" />} label="Best time" value={pkg.bestTime} />}
          </dl>
        </aside>
      </div>
    </article>
  );
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-ocean-600">{icon}</span>
      <div>
        <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</dt>
        <dd className="text-slate-700">{value}</dd>
      </div>
    </div>
  );
}
