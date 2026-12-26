import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { getSettingsCached, getSitePageCached } from "@/components/site/data";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("terms");
  return {
    title: override?.metaTitle || "Booking Terms & Cancellation Policy",
    description: override?.metaDescription || "How booking, prices, payment and cancellations work with WiseAfrica Travel & Tours.",
    alternates: { canonical: "/terms" },
  };
}

export default async function TermsPage() {
  const [s, override] = await Promise.all([getSettingsCached(), getSitePageCached("terms")]);
  const sections = [
    {
      id: "booking",
      title: "Booking terms",
      body: s.bookingTerms,
      extra: [
        "Sending a booking request through this website is not a confirmed booking and no payment is taken at that point.",
        "Shared and private tours are priced separately. Private tours and safaris may be Price on Request, in which case we send a quotation for your group.",
        "Group discounts, where offered, are applied to your quotation and do not change the listed prices.",
      ],
    },
    {
      id: "payment",
      title: "Payment terms",
      body: s.paymentTerms || `A ${s.depositPercent}% deposit secures your booking once WiseAfrica has confirmed the final price.`,
      extra: ["Payments are made through a secure payment link sent by our team after your final price is confirmed."],
    },
    { id: "cancellation", title: "Cancellation policy", body: s.cancellationPolicy, extra: [] as string[] },
  ].filter((x) => x.body || x.extra.length);

  return (
    <>
      <PageHero
        title={override?.heading || "Booking terms & cancellation policy"}
        intro={override?.excerpt || "Please read these terms before sending a booking request."}
        crumbs={[{ label: "Terms" }]}
        image={override?.heroImageUrl || "/images/site/stone-town-street.webp"}
        imageAlt={override?.heroImageAlt}
      />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8">
        <nav aria-label="On this page" className="lg:sticky lg:top-32 lg:self-start">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">On this page</p>
          <ul className="mt-3 flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {sections.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`} className="block rounded-lg px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 hover:text-navy-900">
                  {x.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="max-w-3xl space-y-12">
          {sections.map((x) => (
            <section key={x.id} id={x.id} aria-labelledby={`${x.id}-h`} className="scroll-mt-32">
              <h2 id={`${x.id}-h`} className="text-2xl font-bold text-navy-900">{x.title}</h2>
              {x.body &&
                x.body
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((p, i) => (
                    <p key={i} className="mt-4 leading-relaxed text-slate-700">
                      {p}
                    </p>
                  ))}
              {x.extra.length > 0 && (
                <ul className="mt-4 list-disc space-y-2 pl-5 text-slate-700">
                  {x.extra.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          {override?.body && (
            <div className="border-t border-slate-200 pt-8">
              <RichText content={override.body} />
            </div>
          )}
          <p className="rounded-xl bg-sand-100 p-5 text-sm text-slate-700">
            Questions about these terms?{" "}
            <Link href="/contact" className="font-semibold text-navy-800 underline underline-offset-2">
              Contact us
            </Link>
            {s.email ? (
              <>
                {" "}or email{" "}
                <a href={`mailto:${s.email}`} className="font-semibold text-navy-800 underline underline-offset-2">
                  {s.email}
                </a>
              </>
            ) : null}
            .
          </p>
        </div>
      </div>
    </>
  );
}
