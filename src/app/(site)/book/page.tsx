import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, CreditCard, MessageSquareText } from "lucide-react";
import { formatPriceOption, isOptionValid, todayISO } from "@/lib/pricing";
import { whatsappLink } from "@/lib/format";
import { BookingForm, type BookablePackage } from "@/components/site/booking-form";
import { PageHero } from "@/components/site/page-hero";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getSettingsCached, listPackagesCached } from "@/components/site/data";
import { firstParam } from "@/components/site/site-utils";

export const metadata: Metadata = {
  title: "Request a Booking",
  description:
    "Send a booking request for a Zanzibar tour or Tanzania safari. No payment now: WiseAfrica confirms availability and your final price first.",
  alternates: { canonical: "/book" },
};

export default async function BookPage({ searchParams }: PageProps<"/book">) {
  const sp = await searchParams;
  const requested = firstParam(sp.package);
  const [tours, safaris, settings] = await Promise.all([
    listPackagesCached("zanzibar_tour"),
    listPackagesCached("safari"),
    getSettingsCached(),
  ]);
  const today = todayISO();

  // Only published packages, and only their currently valid options, can be requested.
  const bookable: BookablePackage[] = [...tours, ...safaris]
    .filter((p) => p.status === "published")
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      kind: p.kind,
      durationLabel: p.durationLabel,
      options: p.priceOptions
        .filter((o) => isOptionValid(o, today))
        .sort((a, b) => (a.bookingType === b.bookingType ? a.sort - b.sort : a.bookingType === "shared" ? -1 : 1))
        .map((o) => {
          const d = formatPriceOption(o);
          return {
            id: o.id,
            bookingType: o.bookingType,
            label: o.label,
            priceAmount: o.priceAmount,
            currency: o.currency,
            priceBasis: o.priceBasis,
            isFromPrice: o.isFromPrice,
            minimumGuests: o.minimumGuests,
            maximumGuests: o.maximumGuests,
            validFrom: o.validFrom,
            validTo: o.validTo,
            active: o.active,
            display: {
              heading: d.heading,
              priceText: d.priceText,
              guestsText: d.guestsText,
              basisText: d.basisText,
              priceOnRequest: d.priceOnRequest,
            },
          };
        }),
    }))
    .filter((p) => p.options.length > 0);

  const selected = [...tours, ...safaris].find((p) => p.slug === requested);
  const selectedUnavailable = selected && selected.status !== "published";
  const minDate = addDays(today, 1);
  const wa = whatsappLink(settings.whatsapp, "Hello WiseAfrica, I'd like help with a booking.");

  return (
    <>
      <PageHero
        title="Request a booking"
        intro="Tell us what you would like to do. You don't pay now. We check availability, confirm the final price and then send a secure payment link."
        image="/images/legacy/tour-booking-bg.jpg"
        crumbs={[{ label: "Book" }]}
      />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {selectedUnavailable && (
            <div role="alert" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <strong>{selected.name}</strong> is currently unavailable for booking.{" "}
              <Link href="/contact" className="font-semibold underline">
                Contact us
              </Link>{" "}
              and we will suggest an alternative, or choose another tour below.
            </div>
          )}
          <BookingForm
            packages={bookable}
            initialSlug={requested}
            minDate={minDate}
            depositPercent={settings.depositPercent}
          />
        </div>

        <aside className="space-y-6">
          {selected && selected.primaryImage && !selectedUnavailable && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="relative aspect-[16/10]">
                <Image src={selected.primaryImage} alt="" fill sizes="340px" className="object-cover" />
              </div>
              <div className="p-4">
                <p className="text-xs font-semibold text-ocean-600 uppercase">You are requesting</p>
                <p className="mt-1 font-bold text-navy-900">{selected.name}</p>
                {selected.durationLabel && <p className="text-sm text-slate-600">{selected.durationLabel}</p>}
              </div>
            </div>
          )}
          <div className="rounded-2xl bg-navy-900 p-6 text-white">
            <h2 className="text-lg font-bold">How booking works</h2>
            <ol className="mt-4 space-y-4 text-sm text-navy-100">
              <li className="flex gap-3">
                <MessageSquareText className="h-5 w-5 shrink-0 text-gold-500" aria-hidden="true" />
                <span>
                  <strong className="text-white">1. Send your request.</strong> You get a booking reference straight away.
                </span>
              </li>
              <li className="flex gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-gold-500" aria-hidden="true" />
                <span>
                  <strong className="text-white">2. We confirm your final price</strong> after checking dates, guests, fees and
                  transport.
                </span>
              </li>
              <li className="flex gap-3">
                <CreditCard className="h-5 w-5 shrink-0 text-gold-500" aria-hidden="true" />
                <span>
                  <strong className="text-white">3. Pay securely</strong> by card or mobile money. A {settings.depositPercent}%
                  deposit secures your booking.
                </span>
              </li>
            </ol>
            <Link href="/terms" className="mt-5 inline-block text-sm font-semibold text-gold-400 hover:text-gold-500">
              Booking & cancellation terms →
            </Link>
          </div>
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-whatsapp"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-whatsapp text-white">
                <WhatsAppIcon />
              </span>
              <span className="text-sm">
                <strong className="block text-navy-900">Prefer to chat?</strong>
                <span className="text-slate-600">Message us on WhatsApp, which is quickest for same-day tours.</span>
              </span>
            </a>
          )}
        </aside>
      </div>
    </>
  );
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
