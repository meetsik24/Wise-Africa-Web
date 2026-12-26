/**
 * Package editor state <-> DB package / submit payload. Pure (usable on server and client, unit tested).
 * Initial keys are deterministic ("init-N") so server and client renders match.
 */
import type { ItineraryDay } from "@/db/schema";
import type { PackageInput } from "./schemas";

export type ListItem = { key: string; text: string };
export type ItineraryItem = { key: string; day: string; title: string; description: string };

export type EditorOption = {
  key: string;
  id: number | null;
  bookingType: "shared" | "private";
  label: string;
  priceAmount: string;
  currency: string;
  priceBasis: "per_person" | "per_group";
  isFromPrice: boolean;
  minimumGuests: string;
  maximumGuests: string;
  validFrom: string;
  validTo: string;
  notes: string;
  active: boolean;
};

export type EditorState = {
  kind: "safari" | "zanzibar_tour";
  name: string;
  slug: string;
  destination: string;
  circuit: string;
  durationDays: string;
  durationNights: string;
  durationLabel: string;
  departurePoint: string;
  transport: string;
  transportIncluded: "yes" | "no" | "";
  accommodation: string;
  pickup: string;
  shortDescription: string;
  description: string;
  highlights: ListItem[];
  itinerary: ItineraryItem[];
  whatToBring: ListItem[];
  bestTime: string;
  inclusions: ListItem[];
  exclusions: ListItem[];
  categoryIds: number[];
  featured: boolean;
  status: "draft" | "published" | "unavailable" | "archived";
  sort: string;
  internalNotes: string;
  confirmationNotes: string;
  heading: string;
  metaTitle: string;
  metaDescription: string;
  ogImageUrl: string;
  currentWebsitePriceUsd: string;
  suggestedMinUsd: string;
  suggestedMaxUsd: string;
  priceOptions: EditorOption[];
};

/** Minimal shape of a loaded package (FullPackage satisfies it). */
export interface PackageForEditor {
  kind: "safari" | "zanzibar_tour";
  name: string;
  slug: string;
  destination: string | null;
  circuit: string | null;
  durationDays: number | null;
  durationNights: number | null;
  durationLabel: string | null;
  departurePoint: string | null;
  transport: string | null;
  transportIncluded: boolean | null;
  accommodation: string | null;
  pickup: string | null;
  shortDescription: string | null;
  description: string | null;
  highlights: string[];
  itinerary: ItineraryDay[];
  whatToBring: string[];
  bestTime: string | null;
  inclusions: string[];
  exclusions: string[];
  categories: { id: number }[];
  featured: boolean;
  status: EditorState["status"];
  sort: number;
  internalNotes: string | null;
  confirmationNotes: string | null;
  heading?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  ogImageUrl?: string | null;
  currentWebsitePriceUsd: string | null;
  suggestedMinUsd: string | null;
  suggestedMaxUsd: string | null;
  priceOptions: {
    id: number;
    bookingType: "shared" | "private";
    label: string | null;
    priceAmount: string | null;
    currency: string;
    priceBasis: "per_person" | "per_group";
    isFromPrice: boolean;
    minimumGuests: number;
    maximumGuests: number | null;
    validFrom: string | null;
    validTo: string | null;
    notes: string | null;
    active: boolean;
  }[];
}

const s = (v: string | number | null | undefined) => (v == null ? "" : String(v));
/** "480.00" → "480", "71.50" → "71.5" for friendlier editing. */
const money = (v: string | null | undefined) => (v == null || v === "" ? "" : String(Number(v)));
const items = (arr: string[], prefix: string): ListItem[] => arr.map((text, i) => ({ key: `${prefix}-init-${i}`, text }));

export function emptyEditorState(kind: EditorState["kind"] = "zanzibar_tour"): EditorState {
  return {
    kind,
    name: "",
    slug: "",
    destination: "",
    circuit: "",
    durationDays: "",
    durationNights: "",
    durationLabel: "",
    departurePoint: kind === "zanzibar_tour" ? "Zanzibar" : "",
    transport: "",
    transportIncluded: "",
    accommodation: "",
    pickup: "",
    shortDescription: "",
    description: "",
    highlights: [],
    itinerary: [],
    whatToBring: [],
    bestTime: "",
    inclusions: [],
    exclusions: [],
    categoryIds: [],
    featured: false,
    status: "draft",
    sort: "0",
    internalNotes: "",
    confirmationNotes: "",
    heading: "",
    metaTitle: "",
    metaDescription: "",
    ogImageUrl: "",
    currentWebsitePriceUsd: "",
    suggestedMinUsd: "",
    suggestedMaxUsd: "",
    priceOptions: [],
  };
}

export function toEditorState(p: PackageForEditor): EditorState {
  return {
    kind: p.kind,
    name: p.name,
    slug: p.slug,
    destination: s(p.destination),
    circuit: s(p.circuit),
    durationDays: s(p.durationDays),
    durationNights: s(p.durationNights),
    durationLabel: s(p.durationLabel),
    departurePoint: s(p.departurePoint),
    transport: s(p.transport),
    transportIncluded: p.transportIncluded === true ? "yes" : p.transportIncluded === false ? "no" : "",
    accommodation: s(p.accommodation),
    pickup: s(p.pickup),
    shortDescription: s(p.shortDescription),
    description: s(p.description),
    highlights: items(p.highlights ?? [], "hl"),
    itinerary: (p.itinerary ?? []).map((d, i) => ({ key: `day-init-${i}`, day: s(d.day), title: d.title ?? "", description: d.description ?? "" })),
    whatToBring: items(p.whatToBring ?? [], "wtb"),
    bestTime: s(p.bestTime),
    inclusions: items(p.inclusions, "inc"),
    exclusions: items(p.exclusions, "exc"),
    categoryIds: p.categories.map((c) => c.id),
    featured: p.featured,
    status: p.status,
    sort: s(p.sort),
    internalNotes: s(p.internalNotes),
    confirmationNotes: s(p.confirmationNotes),
    heading: s(p.heading),
    metaTitle: s(p.metaTitle),
    metaDescription: s(p.metaDescription),
    ogImageUrl: s(p.ogImageUrl),
    currentWebsitePriceUsd: money(p.currentWebsitePriceUsd),
    suggestedMinUsd: money(p.suggestedMinUsd),
    suggestedMaxUsd: money(p.suggestedMaxUsd),
    priceOptions: p.priceOptions.map((o, i) => ({
      key: `opt-init-${i}`,
      id: o.id,
      bookingType: o.bookingType,
      label: s(o.label),
      priceAmount: money(o.priceAmount),
      currency: o.currency,
      priceBasis: o.priceBasis,
      isFromPrice: o.isFromPrice,
      minimumGuests: s(o.minimumGuests),
      maximumGuests: s(o.maximumGuests),
      validFrom: s(o.validFrom),
      validTo: s(o.validTo),
      notes: s(o.notes),
      active: o.active,
    })),
  };
}

/** Editor state → JSON payload validated by packageSchema on the server. */
export function toPayload(st: EditorState): PackageInput {
  return {
    kind: st.kind,
    name: st.name,
    slug: st.slug,
    destination: st.destination,
    circuit: st.circuit,
    durationDays: st.durationDays,
    durationNights: st.durationNights,
    durationLabel: st.durationLabel,
    departurePoint: st.departurePoint,
    transport: st.transport,
    transportIncluded: st.transportIncluded,
    accommodation: st.accommodation,
    pickup: st.pickup,
    shortDescription: st.shortDescription,
    description: st.description,
    highlights: st.highlights.map((x) => x.text),
    itinerary: st.itinerary.map(({ day, title, description }) => ({ day, title, description })),
    whatToBring: st.whatToBring.map((x) => x.text),
    bestTime: st.bestTime,
    inclusions: st.inclusions.map((x) => x.text),
    exclusions: st.exclusions.map((x) => x.text),
    categoryIds: st.categoryIds,
    featured: st.featured,
    status: st.status,
    sort: st.sort,
    internalNotes: st.internalNotes,
    confirmationNotes: st.confirmationNotes,
    heading: st.heading,
    metaTitle: st.metaTitle,
    metaDescription: st.metaDescription,
    ogImageUrl: st.ogImageUrl,
    currentWebsitePriceUsd: st.currentWebsitePriceUsd,
    suggestedMinUsd: st.suggestedMinUsd,
    suggestedMaxUsd: st.suggestedMaxUsd,
    priceOptions: st.priceOptions.map((o) => ({
      id: o.id,
      bookingType: o.bookingType,
      label: o.label,
      priceAmount: o.priceAmount,
      currency: o.currency as "USD" | "TZS",
      priceBasis: o.priceBasis,
      isFromPrice: o.isFromPrice,
      minimumGuests: o.minimumGuests,
      maximumGuests: o.maximumGuests,
      validFrom: o.validFrom,
      validTo: o.validTo,
      notes: o.notes,
      active: o.active,
    })),
  };
}
