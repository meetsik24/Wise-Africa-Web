import Link from "next/link";
import { RANGE_OPTIONS, type RangeKey } from "./queries";

/** Segmented date-range selector driven by ?range= (works without JavaScript). */
export function RangeTabs({ current, basePath }: { current: RangeKey; basePath: string }) {
  return (
    <nav aria-label="Date range" className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
      {RANGE_OPTIONS.map((r) => (
        <Link
          key={r.key}
          href={`${basePath}?range=${r.key}`}
          aria-current={r.key === current ? "page" : undefined}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
            r.key === current ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          {r.label}
        </Link>
      ))}
    </nav>
  );
}
