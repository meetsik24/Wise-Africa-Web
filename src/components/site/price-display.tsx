import { formatMoney, getDisplayPrices, type PriceDisplay as PriceDisplayData, type PriceOptionLike } from "@/lib/pricing";

type PackageKind = "safari" | "zanzibar_tour";

const PRIVATE_FALLBACK: Pick<PriceDisplayData, "heading" | "priceText" | "guestsText" | "basisText" | "priceOnRequest"> = {
  heading: "Private tour",
  priceText: "Price on Request",
  guestsText: null,
  basisText: null,
  priceOnRequest: true,
};

/**
 * Brief-compliant price display (Safari brief s.8, Zanzibar brief C):
 * - shared and private are shown separately and never mixed
 * - "From USD …" when the option is a from-price, with the basis (per person / for the group)
 * - minimum guests shown when > 1
 * - Zanzibar tours without a private option show "Private tour: Price on Request"
 * Group discounts are never applied here.
 */
export function PriceDisplay({
  options,
  kind = "zanzibar_tour",
  showPrivateFallback,
  compact = false,
}: {
  options: PriceOptionLike[];
  kind?: PackageKind;
  showPrivateFallback?: boolean;
  compact?: boolean;
}) {
  const { shared, private: priv } = getDisplayPrices(options);
  const fallback = showPrivateFallback ?? kind === "zanzibar_tour";
  const privateDisplay = priv ?? (fallback ? PRIVATE_FALLBACK : null);

  if (compact) {
    const main = shared && !shared.priceOnRequest ? shared : priv && !priv.priceOnRequest ? priv : null;
    // Cards show one price only; the private option is explained on the detail page.
    const fromPrice = main?.priceText.startsWith("From ");
    const perGroup = main?.basisText === "price for the group";
    const meta = [main?.bookingType === "private" ? "private" : null, perGroup ? "per group" : "per person", main?.guestsText?.toLowerCase()]
      .filter(Boolean)
      .join(" · ");
    return (
      <div className="min-w-0 leading-tight">
        {main && main.amount !== null ? (
          <>
            <div className="whitespace-nowrap text-navy-900">
              {fromPrice && <span className="mr-1 text-xs text-slate-500">from</span>}
              <span className="text-lg font-bold">{formatMoney(main.amount, main.currency)}</span>
            </div>
            <div className="text-xs text-slate-500">{meta}</div>
          </>
        ) : (
          <div className="text-base font-bold text-navy-900">Price on request</div>
        )}
      </div>
    );
  }

  if (!shared && !privateDisplay) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="text-xl font-bold text-navy-900">Price on Request</div>
        <p className="text-sm text-slate-500">Contact us for a quotation.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {shared && <PriceBox d={shared} kind={kind} />}
      {privateDisplay && <PriceBox d={privateDisplay} kind={kind} />}
    </div>
  );
}

function PriceBox({
  d,
  kind,
}: {
  d: Pick<PriceDisplayData, "heading" | "priceText" | "guestsText" | "basisText" | "priceOnRequest"> & {
    bookingType?: "shared" | "private";
  };
  kind: PackageKind;
}) {
  const isPrivate = d.bookingType !== "shared";
  const title = `${isPrivate ? "Private" : "Shared"} ${kind === "safari" ? "safari" : "tour"}`;
  const extraLabel = [title.toLowerCase(), "per person", "private tour", "shared tour"].includes(d.heading.toLowerCase())
    ? null
    : d.heading;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase ${
            isPrivate ? "bg-navy-50 text-navy-800" : "bg-ocean-100 text-ocean-600"
          }`}
        >
          {title}
        </span>
        {extraLabel && <span className="text-xs text-slate-500">{extraLabel}</span>}
      </div>
      <div className="mt-1 text-xl font-bold text-navy-900">{d.priceText}</div>
      {d.guestsText && <div className="text-sm text-slate-600">{d.guestsText}</div>}
      {d.priceOnRequest ? (
        <p className="mt-1 text-sm text-slate-500">
          {isPrivate
            ? `Your own ${kind === "safari" ? "vehicle and guide" : "guide and transport"}. We send you a private quotation for your group.`
            : "We send you a quotation for your dates and group."}
        </p>
      ) : (
        isPrivate &&
        d.basisText && <p className="mt-1 text-sm text-slate-500">Private booking, {d.basisText}.</p>
      )}
    </div>
  );
}
