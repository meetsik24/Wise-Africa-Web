import { getDisplayPrices, type PriceOptionLike } from "@/lib/pricing";

/**
 * Brief section 8: shared and private prices are shown separately and never mixed.
 * When a package has no private option, private tours are "Price on Request" (Zanzibar brief C).
 */
export function PriceDisplay({
  options,
  showPrivateFallback = true,
  compact = false,
}: {
  options: PriceOptionLike[];
  showPrivateFallback?: boolean;
  compact?: boolean;
}) {
  const { shared, private: priv } = getDisplayPrices(options);
  const privateDisplay =
    priv ??
    (showPrivateFallback
      ? { heading: "Private tour", priceText: "Price on Request", guestsText: null, basisText: null, priceOnRequest: true }
      : null);

  if (compact) {
    const main = shared && !shared.priceOnRequest ? shared : priv && !priv.priceOnRequest ? priv : null;
    return (
      <div className="leading-tight">
        <div className="text-lg font-bold text-navy-900">{main ? main.priceText : "Price on Request"}</div>
        {main?.guestsText && <div className="text-xs text-slate-500">{main.guestsText}</div>}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {shared && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold tracking-wide text-ocean-600 uppercase">{shared.heading}</div>
          <div className="mt-1 text-xl font-bold text-navy-900">{shared.priceText}</div>
          {shared.guestsText && <div className="text-sm text-slate-500">{shared.guestsText}</div>}
        </div>
      )}
      {privateDisplay && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold tracking-wide text-ocean-600 uppercase">{privateDisplay.heading}</div>
          <div className="mt-1 text-xl font-bold text-navy-900">{privateDisplay.priceText}</div>
          {privateDisplay.guestsText && <div className="text-sm text-slate-500">{privateDisplay.guestsText}</div>}
          {privateDisplay.priceOnRequest && (
            <div className="text-sm text-slate-500">Exclusive vehicle/guide — we send a private quotation.</div>
          )}
        </div>
      )}
    </div>
  );
}
