import Link from "next/link";
import Image from "next/image";
import type { SiteSettings } from "@/lib/server/common";

export function SiteFooter({ s }: { s: SiteSettings }) {
  return (
    <footer className="mt-20 bg-navy-950 text-navy-100">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2">
            <Image src="/brand/logo.png" alt="" width={44} height={44} className="rounded-full bg-white" />
            <span className="font-display text-lg font-bold text-white">{s.companyName}</span>
          </div>
          <p className="mt-3 max-w-md text-sm text-navy-100/80">{s.tagline}. Based in Zanzibar — day tours, ocean trips and national-park safaris across Tanzania.</p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Explore</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/zanzibar-tours" className="hover:text-white">Zanzibar Tours</Link></li>
            <li><Link href="/safaris" className="hover:text-white">Safaris</Link></li>
            <li><Link href="/about" className="hover:text-white">About us</Link></li>
            <li><Link href="/terms" className="hover:text-white">Booking & cancellation terms</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-white">Contact</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {s.address && <li>{s.address}</li>}
            {s.phone && <li><a href={`tel:${s.phone.replace(/\s/g, "")}`} className="hover:text-white">{s.phone}</a></li>}
            {s.email && <li><a href={`mailto:${s.email}`} className="hover:text-white">{s.email}</a></li>}
            {Object.entries(s.socials ?? {}).filter(([, v]) => v).map(([k, v]) => (
              <li key={k}><a href={v!} target="_blank" rel="noopener noreferrer" className="capitalize hover:text-white">{k}</a></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-navy-100/60">
        © {new Date().getFullYear()} {s.companyName}. Prices are indicative starting prices in USD; final prices are confirmed on booking.
      </div>
    </footer>
  );
}
