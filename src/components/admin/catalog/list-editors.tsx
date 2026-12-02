"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import type { ItineraryItem, ListItem } from "./editor-state";

let seq = 0;
export function newKey(prefix = "k") {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = arr.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

const smallBtn = "btn btn-ghost h-8 w-8 shrink-0 p-0";

/** Dynamic list of text items (add / remove / reorder). Enter in the last row adds a new one. */
export function StringListEditor({
  id,
  label,
  items,
  onChange,
  placeholder,
  addLabel = "Add item",
  hint,
  error,
}: {
  id: string;
  label: string;
  items: ListItem[];
  onChange: (items: ListItem[]) => void;
  placeholder?: string;
  addLabel?: string;
  hint?: string;
  error?: string[];
}) {
  const add = (focus = true) => {
    const key = newKey(id);
    onChange([...items, { key, text: "" }]);
    if (focus) setTimeout(() => document.getElementById(`${id}-${key}`)?.focus(), 0);
  };
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      {hint && <p className="-mt-0.5 mb-2 text-xs text-slate-500">{hint}</p>}
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-center gap-1">
            <span className="w-5 shrink-0 text-right text-xs text-slate-400">{i + 1}.</span>
            <input
              id={`${id}-${it.key}`}
              className="input"
              value={it.text}
              placeholder={placeholder}
              aria-label={`${label} item ${i + 1}`}
              onChange={(e) => onChange(items.map((x) => (x.key === it.key ? { ...x, text: e.target.value } : x)))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (i === items.length - 1) add();
                  else document.getElementById(`${id}-${items[i + 1].key}`)?.focus();
                }
              }}
            />
            <button type="button" className={smallBtn} onClick={() => onChange(move(items, i, i - 1))} disabled={i === 0} aria-label="Move up">
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              className={smallBtn}
              onClick={() => onChange(move(items, i, i + 1))}
              disabled={i === items.length - 1}
              aria-label="Move down"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button type="button" className={`${smallBtn} text-red-600`} onClick={() => onChange(items.filter((x) => x.key !== it.key))} aria-label="Remove">
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>
      {items.length === 0 && <p className="text-sm text-slate-400">No items yet.</p>}
      <button type="button" className="btn btn-outline mt-2 h-8 text-xs" onClick={() => add()}>
        <Plus className="h-3.5 w-3.5" /> {addLabel}
      </button>
      {error && <p className="mt-1 text-xs text-red-600">{error.join(", ")}</p>}
    </fieldset>
  );
}

export function ItineraryEditor({ items, onChange }: { items: ItineraryItem[]; onChange: (items: ItineraryItem[]) => void }) {
  const update = (key: string, patch: Partial<ItineraryItem>) => onChange(items.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  return (
    <fieldset>
      <legend className="label">Itinerary</legend>
      <p className="-mt-0.5 mb-2 text-xs text-slate-500">One entry per day (or per stop for day tours). Reorder with the arrows.</p>
      <ol className="space-y-3">
        {items.map((it, i) => (
          <li key={it.key} className="rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor={`it-day-${it.key}`}>
                Day
              </label>
              <input
                id={`it-day-${it.key}`}
                className="input w-20"
                inputMode="numeric"
                value={it.day}
                onChange={(e) => update(it.key, { day: e.target.value })}
              />
              <input
                className="input min-w-40 flex-1"
                placeholder="Title, e.g. Arrival in Arusha"
                aria-label={`Day ${it.day} title`}
                value={it.title}
                onChange={(e) => update(it.key, { title: e.target.value })}
              />
              <div className="flex">
                <button type="button" className={smallBtn} onClick={() => onChange(move(items, i, i - 1))} disabled={i === 0} aria-label="Move up">
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={smallBtn}
                  onClick={() => onChange(move(items, i, i + 1))}
                  disabled={i === items.length - 1}
                  aria-label="Move down"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" className={`${smallBtn} text-red-600`} onClick={() => onChange(items.filter((x) => x.key !== it.key))} aria-label="Remove day">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <textarea
              className="input mt-2"
              rows={3}
              placeholder="What happens on this day"
              aria-label={`Day ${it.day} description`}
              value={it.description}
              onChange={(e) => update(it.key, { description: e.target.value })}
            />
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="btn btn-outline mt-2 h-8 text-xs"
        onClick={() => {
          const last = Number(items[items.length - 1]?.day) || 0;
          onChange([...items, { key: newKey("day"), day: String(last + 1), title: "", description: "" }]);
        }}
      >
        <Plus className="h-3.5 w-3.5" /> Add day
      </button>
    </fieldset>
  );
}
