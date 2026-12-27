import Link from "next/link";
import Image from "next/image";
import { Mail, MapPin, Phone } from "lucide-react";
import type { SiteSettings } from "@/lib/server/common";
import { whatsappLink } from "@/lib/format";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";
import { socialLabel } from "@/components/site/site-utils";

export function SiteFooter({ s }: { s: SiteSettings }) {
  const wa = whatsappLink(s.whatsapp, "Hello WiseAfrica, I'd like to ask about a tour.");
  const socials = Object.entries(s.socials ?? {}).filter((e): e is [string, string] => Boolean(e[1]));
  return (
    <footer className="mt-20 bg-navy-950 text-navy-100">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <Link href="/" className="inline-flex items-center gap-3">
            <Image src="/brand/logo-mark.png" alt="WiseAfrica Travel & Tours logo" width={48} height={48} className="rounded-full bg-white p-0.5" />
            <span className="font-display text-lg font-bold text-white">{s.companyName}</span>
          </Link>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-navy-100/80">
            Zanzibar day tours and Tanzania safaris, from our office in Stone Town.
          </p>
          {wa && (
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              className="btn mt-5 bg-whatsapp text-white hover:brightness-110"
            >
              <WhatsAppIcon className="h-4 w-4" /> WhatsApp {s.whatsapp}
            </a>
          )}
        </div>
        <div className="lg:col-span-2">
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">Explore</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/zanzibar-tours" className="hover:text-white">Zanzibar Tours</Link></li>
            <li><Link href="/safaris" className="hover:text-white">Tanzania Safaris</Link></li>
            <li><Link href="/services" className="hover:text-white">Transfers &amp; Car Hire</Link></li>
            <li><Link href="/destinations" className="hover:text-white">Destinations</Link></li>
            <li><Link href="/blog" className="hover:text-white">Travel Blog</Link></li>
            <li><Link href="/book" className="hover:text-white">Request a booking</Link></li>
            <li><Link href="/about" className="hover:text-white">About us</Link></li>
          </ul>
        </div>
        <div className="lg:col-span-2">
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">Help</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/contact" className="hover:text-white">Contact</Link></li>
            <li><Link href="/terms" className="hover:text-white">Booking terms</Link></li>
            <li><Link href="/terms#cancellation" className="hover:text-white">Cancellation policy</Link></li>
          </ul>
        </div>
        <div className="lg:col-span-3">
          <h2 className="text-sm font-semibold tracking-wide text-white uppercase">Contact</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {s.address && (
              <li className="flex gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                {s.mapUrl ? (
                  <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">{s.address}</a>
                ) : (
                  s.address
                )}
              </li>
            )}
            {s.phone && (
              <li className="flex gap-2">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="hover:text-white">{s.phone}</a>
              </li>
            )}
            {s.email && (
              <li className="flex gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                <a href={`mailto:${s.email}`} className="break-all hover:text-white">{s.email}</a>
              </li>
            )}
            {s.salesEmail && (
              <li className="flex gap-2">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" aria-hidden="true" />
                <a href={`mailto:${s.salesEmail}`} className="break-all hover:text-white">{s.salesEmail}</a>
              </li>
            )}
            {socials.length > 0 && (
              <li className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                {socials.map(([k, v]) => (
                  <a key={k} href={v} target="_blank" rel="noopener noreferrer" className="font-medium text-white/90 hover:text-white">
                    {socialLabel(k)}
                  </a>
                ))}
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-5 text-xs text-navy-100/60 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} {s.companyName}. Prices are in USD. We confirm your final price before you pay.
        </div>
      </div>
    </footer>
  );
}
