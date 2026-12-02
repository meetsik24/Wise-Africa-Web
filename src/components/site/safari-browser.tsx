import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import type { FullPackage } from "@/lib/server/catalog";
import { PackageCard } from "@/components/site/package-card";
import { departureBase, departureSlug } from "@/components/site/site-utils";

interface Cat {
  id: number;
  slug: string;
  name: string;
  description: string | null;
}

/**
 * Safari listing with category (8 brief categories) and departure-point filters.
 * Filters are plain links (GET), so they work without JavaScript and are shareable.
 */
export function SafariBrowser({
  categories,
  safaris,
  activeCategory,
  activeFrom,
  hrefFor,
}: {
  categories: Cat[];
  safaris: FullPackage[];
  activeCategory: Cat | null;
  activeFrom: string | null;
  hrefFor: (category: string | null, from: string | null) => string;
}) {
  // departure points present in the catalogue, most common first
  const counts = new Map<string, { label: string; n: number }>();
  for (const s of safaris) {
    const base = departureBase(s.departurePoint);
    if (!base) continue;
    const key = departureSlug(base);
    counts.set(key, { label: base, n: (counts.get(key)?.n ?? 0) + 1 });
  }
  const departures = [...counts.entries()].sort((a, b) => b[1].n - a[1].n);
  const fromLabel = activeFrom ? counts.get(activeFrom)?.label ?? null : null;

  const byCategory = activeCategory ? safaris.filter((s) => s.categories.some((c) => c.id === activeCategory.id)) : safaris;
  const results = fromLabel ? byCategory.filter((s) => departureSlug(departureBase(s.departurePoint) ?? "") === activeFrom) : byCategory;

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap transition ${
      active ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-navy-900"
    }`;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Filter safaris
        </div>
        <nav aria-label="Safari categories" className="mt-3">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Category</p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            <Link href={hrefFor(null, activeFrom)} className={chip(!activeCategory)} aria-current={!activeCategory ? "page" : undefined}>
              All safaris
            </Link>
            {categories.map((c) => (
              <Link
                key={c.id}
                href={hrefFor(c.slug, activeFrom)}
                className={chip(activeCategory?.id === c.id)}
                aria-current={activeCategory?.id === c.id ? "page" : undefined}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </nav>
        {departures.length > 1 && (
          <nav aria-label="Departure point" className="mt-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Departure point</p>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              <Link href={hrefFor(activeCategory?.slug ?? null, null)} className={chip(!fromLabel)} aria-current={!fromLabel ? "page" : undefined}>
                Any
              </Link>
              {departures.map(([key, { label }]) => (
                <Link
                  key={key}
                  href={hrefFor(activeCategory?.slug ?? null, key)}
                  className={chip(activeFrom === key)}
                  aria-current={activeFrom === key ? "page" : undefined}
                >
                  From {label}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </div>

      {activeCategory?.description && (
        <div className="mt-8 max-w-3xl">
          <h2 className="text-2xl font-bold text-navy-900">{activeCategory.name}</h2>
          <p className="mt-2 text-slate-600">{activeCategory.description}</p>
        </div>
      )}

      <p className="mt-6 text-sm text-slate-600" aria-live="polite">
        Showing {results.length} safari{results.length === 1 ? "" : "s"}
        {activeCategory ? ` in ${activeCategory.name}` : ""}
        {fromLabel ? ` departing from ${fromLabel}` : ""}. Shared safari prices are per person; private safaris are Price on
        Request.
      </p>

      {results.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-sand-50 p-10 text-center">
          <p className="text-slate-700">No safaris match these filters.</p>
          <Link href={hrefFor(null, null)} className="btn btn-primary mt-4">
            Show all safaris
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((p, i) => (
            <PackageCard key={p.id} pkg={p} priority={i < 3} headingLevel="h2" />
          ))}
        </div>
      )}
    </div>
  );
}
