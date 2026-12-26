import type { Metadata } from "next";
import { AtSign, Clock, Mail, MapPin, Phone } from "lucide-react";
import { whatsappLink } from "@/lib/format";
import { PageHero } from "@/components/site/page-hero";
import { ContactForm } from "@/components/site/contact-form";
import { RichText } from "@/components/site/rich-text";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { getSettingsCached, getSitePageCached } from "@/components/site/data";
import { socialLabel } from "@/components/site/site-utils";

export async function generateMetadata(): Promise<Metadata> {
  const override = await getSitePageCached("contact");
  return {
    title: override?.metaTitle || "Contact Us",
    description:
      override?.metaDescription ||
      "Contact WiseAfrica Travel & Tours by WhatsApp, email or the contact form for Zanzibar tours, transfers, car hire and Tanzania safaris.",
    alternates: { canonical: "/contact" },
  };
}

export default async function ContactPage() {
  const [s, override] = await Promise.all([getSettingsCached(), getSitePageCached("contact")]);
  const wa = whatsappLink(s.whatsapp, "Hello WiseAfrica, I'd like to ask about a tour.");
  const socials = Object.entries(s.socials ?? {}).filter((e): e is [string, string] => Boolean(e[1]));

  return (
    <>
      <PageHero
        title={override?.heading || "Contact us"}
        intro={override?.excerpt || "Questions about a tour, a safari, transfer or car hire? Send us a message and we'll reply by email or WhatsApp."}
        image={override?.heroImageUrl || undefined}
        imageAlt={override?.heroImageAlt}
        crumbs={[{ label: "Contact" }]}
      />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:px-8">
        <aside className="space-y-4">
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 rounded-2xl bg-whatsapp p-5 text-white shadow-sm transition hover:brightness-110"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20">
                <WhatsAppIcon className="h-6 w-6" />
              </span>
              <span>
                <span className="block font-bold">Chat on WhatsApp</span>
                <span className="text-sm text-white/90">{s.whatsapp}</span>
              </span>
            </a>
          )}
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {s.email && (
              <ContactRow icon={Mail} label="General questions">
                <a href={`mailto:${s.email}`} className="break-all text-navy-800 hover:underline">{s.email}</a>
              </ContactRow>
            )}
            {s.salesEmail && (
              <ContactRow icon={Mail} label="Bookings and quotes">
                <a href={`mailto:${s.salesEmail}`} className="break-all text-navy-800 hover:underline">{s.salesEmail}</a>
              </ContactRow>
            )}
            {s.phone && s.phone !== s.whatsapp && (
              <ContactRow icon={Phone} label="Phone">
                <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="text-navy-800 hover:underline">{s.phone}</a>
              </ContactRow>
            )}
            {s.address && (
              <ContactRow icon={MapPin} label="Office">
                {s.address}
                {s.mapUrl && (
                  <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block font-semibold text-ocean-600 hover:underline">
                    Open in Google Maps
                  </a>
                )}
              </ContactRow>
            )}
            {s.officeHours && (
              <ContactRow icon={Clock} label="Office hours">
                {s.officeHours}
              </ContactRow>
            )}
            {socials.map(([k, v]) => (
              <ContactRow key={k} icon={AtSign} label={socialLabel(k)}>
                <a href={v} target="_blank" rel="noopener noreferrer" className="break-all text-navy-800 hover:underline">
                  {v.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                </a>
              </ContactRow>
            ))}
          </ul>
          <p className="text-sm text-slate-500">
            Already sent a booking request? Please include your booking reference (WA-…) in your message.
          </p>
        </aside>

        <section aria-labelledby="form-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <h2 id="form-title" className="text-2xl font-bold text-navy-900">Send us a message</h2>
          <p className="mt-1 mb-6 text-sm text-slate-600">Fields marked * are required.</p>
          <ContactForm />
          {override?.body && (
            <div className="mt-8 border-t border-slate-200 pt-6">
              <RichText content={override.body} />
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function ContactRow({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 p-4">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-ocean-600" aria-hidden="true" />
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-slate-500">{label}</p>
        <div className="mt-0.5 text-slate-800">{children}</div>
      </div>
    </li>
  );
}
