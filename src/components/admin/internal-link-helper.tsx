"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Link2, Plus } from "lucide-react";
import type { InternalLinkTarget } from "@/lib/server/cms";

/**
 * Reusable internal-link picker for Markdown textareas in Admin (packages, blog, destinations, landing pages, services).
 * Clicking "Insert" appends `[Label](/path)` via `onInsert`; clicking "Copy" copies the Markdown snippet.
 */
export function InternalLinkHelper({
  targets,
  onInsert,
}: {
  targets: InternalLinkTarget[];
  onInsert?: (markdownLink: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return targets.slice(0, 24);
    return targets
      .filter((t) => t.label.toLowerCase().includes(q) || t.path.toLowerCase().includes(q) || t.group.toLowerCase().includes(q))
      .slice(0, 30);
  }, [targets, query]);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Link2 className="h-3.5 w-3.5 text-ocean-600" />
          <span>
            Supports Markdown: <code className="rounded bg-white px-1">## Heading</code>,{" "}
            <code className="rounded bg-white px-1">**bold**</code>,{" "}
            <code className="rounded bg-white px-1">[link text](/tours/slug)</code>,{" "}
            <code className="rounded bg-white px-1">![alt text](/images/...)</code>
          </span>
        </div>
        <button type="button" onClick={() => setOpen((o) => !o)} className="btn btn-outline h-7 px-2.5 text-xs">
          <Link2 className="h-3.5 w-3.5" /> {open ? "Hide link picker" : "Insert internal link"}
        </button>
      </div>
      {open && (
        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tours, safaris, services, destinations, blog posts…"
            className="input h-8 bg-white text-xs"
          />
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-500">No matching pages found.</p>
          ) : (
            <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              {filtered.map((t) => {
                const md = `[${t.label}](${t.path})`;
                return (
                  <li key={`${t.group}:${t.path}`} className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-navy-900">{t.label}</span>
                      <span className="ml-2 text-slate-400">{t.path}</span>
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{t.group}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {onInsert && (
                        <button
                          type="button"
                          onClick={() => onInsert(md)}
                          className="btn btn-outline h-6 px-2 text-[11px]"
                          title="Insert link into content"
                        >
                          <Plus className="h-3 w-3" /> Insert
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(md);
                            setCopiedPath(t.path);
                            setTimeout(() => setCopiedPath((prev) => (prev === t.path ? null : prev)), 1500);
                          } catch {
                            onInsert?.(md);
                          }
                        }}
                        className="btn btn-ghost h-6 px-2 text-[11px]"
                        title="Copy Markdown link"
                      >
                        {copiedPath === t.path ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
