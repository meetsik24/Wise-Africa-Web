import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/site/page-hero";
import { RichText } from "@/components/site/rich-text";
import { getSettingsCached, getSitePageCached } from "@/components/site/data";
import { whatsappLink } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("about");
  const title = override?.metaTitle || "About Us";
  const description =
    override?.metaDescription ||
    "WiseAfrica Travel & Tours is a Tanzanian tour company with an office in Stone Town, Zanzibar. We run Zanzibar day tours, transfers, car hire and safaris across Tanzania.";
  return {
    title,
    description,
    alternates: { canonical: "/about" },
    openGraph: { title, description, url: "/about" },
  };
}

const ON_REQUEST = [
  "Hotels and beach stays in Zanzibar",
  "Airport and ferry transfers",
  "Car hire (Toyota Alphard, Toyota Noah, Volkswagen)",
  "Kilimanjaro and Mount Meru treks",
  "Group, school and corporate trips",
  "Honeymoon itineraries",
  "Multi-day trips that combine a safari with the island",
];

export default async function AboutPage() {
  const [s, override] = await Promise.all([getSettingsCached(), getSitePageCached("about")]);
  const wa = whatsappLink(s.whatsapp, "Hello WiseAfrica, I have a question.");
  return (
    <>
      <PageHero
        title={override?.heading || "About WiseAfrica Travel & Tours"}
        intro={override?.excerpt || "A Tanzanian tour company with an office in Stone Town, Zanzibar."}
        image={override?.heroImageUrl || undefined}
        imageAlt={override?.heroImageAlt}
        crumbs={[{ label: "About" }]}
      />

      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[3fr_2fr] lg:px-8">
        <div className="max-w-2xl space-y-5 leading-relaxed text-slate-700">
          {override?.body ? (
            <RichText content={override.body} className="space-y-5 leading-relaxed text-slate-700" />
          ) : (
            <>
              <h2 className="text-2xl font-bold text-navy-900">What we do</h2>
              <p>
                We run day tours around Zanzibar: boat trips to the sandbanks and reefs, Stone Town walks, spice farms, Jozani
                Forest and the beaches of the north and east coast. We also arrange safaris on the mainland, from a one-day
                fly-in to Nyerere to several days in the Serengeti and Ngorongoro.
              </p>
              <p>
                Every tour on this site has its price listed. Zanzibar tour prices are per person. Safari prices are starting
                prices for two or more guests sharing, because the real cost depends on dates, group size, park fees and
                flights. We confirm the final price with you before we ask for any payment.
              </p>
              <p>
                Most tours can be done shared, with other travellers, or private, with your own vehicle and guide. Private
                tours are quoted on request.
              </p>
            </>
          )}

          <h2 className="pt-6 text-2xl font-bold text-navy-900">Also on request</h2>
          <p>Not everything we arrange is listed here. Ask us about:</p>
          <ul className="list-disc space-y-1 pl-5">
            {ON_REQUEST.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3 pt-4">
            <Link href="/zanzibar-tours" className="btn btn-primary">
              Zanzibar tours
            </Link>
            <Link href="/safaris" className="btn btn-outline">
              Safaris
            </Link>
            <Link href="/services" className="btn btn-outline">
              Transfers &amp; Car Hire
            </Link>
          </div>
        </div>

        <aside className="h-fit rounded-xl border border-slate-200 bg-sand-50 p-6">
          <h2 className="font-bold text-navy-900">Visit or contact us</h2>
          <dl className="mt-4 space-y-4 text-sm">
            {s.address && (
              <div>
                <dt className="text-slate-500">Office</dt>
                <dd className="font-medium text-slate-800">
                  {s.address}
                  {s.mapUrl && (
                    <>
                      {" "}
                      <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" className="text-ocean-600 underline">
                        Map
                      </a>
                    </>
                  )}
                </dd>
              </div>
            )}
            {s.whatsapp && (
              <div>
                <dt className="text-slate-500">Phone and WhatsApp</dt>
                <dd className="font-medium text-slate-800">
                  {wa ? (
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {s.whatsapp}
                    </a>
                  ) : (
                    s.whatsapp
                  )}
                </dd>
              </div>
            )}
            {s.email && (
              <div>
                <dt className="text-slate-500">General questions</dt>
                <dd>
                  <a href={`mailto:${s.email}`} className="font-medium text-slate-800 hover:underline">
                    {s.email}
                  </a>
                </dd>
              </div>
            )}
            {s.salesEmail && (
              <div>
                <dt className="text-slate-500">Bookings and quotes</dt>
                <dd>
                  <a href={`mailto:${s.salesEmail}`} className="font-medium text-slate-800 hover:underline">
                    {s.salesEmail}
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </aside>
      </section>
    </>
  );
}
