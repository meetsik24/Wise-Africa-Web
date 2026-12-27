"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X, Phone, Mail } from "lucide-react";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/zanzibar-tours", label: "Zanzibar Tours" },
  { href: "/safaris", label: "Safaris" },
  { href: "/services", label: "Services" },
  { href: "/destinations", label: "Destinations" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader({ phone, email }: { phone: string | null; email: string | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const active = (h: string) => (h === "/" ? pathname === "/" : pathname.startsWith(h));
  return (
    <header className="sticky top-0 z-40 bg-white/95 shadow-sm backdrop-blur">
      <div className="hidden bg-navy-900 text-xs text-navy-100 sm:block">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-6 px-4 py-1.5 sm:px-6 lg:px-8">
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 hover:text-white">
              <Phone className="h-3 w-3" /> {phone}
            </a>
          )}
          {email && (
            <a href={`mailto:${email}`} className="inline-flex items-center gap-1 hover:text-white">
              <Mail className="h-3 w-3" /> {email}
            </a>
          )}
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2" aria-label="WiseAfrica Travel & Tours home">
          <Image src="/brand/logo-mark.png" alt="WiseAfrica Travel & Tours logo" width={44} height={44} priority />
          <div className="leading-tight">
            <div className="font-display text-lg font-extrabold text-navy-900">WiseAfrica</div>
            <div className="text-[10px] font-semibold tracking-[0.2em] text-gold-600">TRAVEL & TOURS</div>
          </div>
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${active(n.href) ? "text-navy-900" : "text-slate-600 hover:text-navy-900"}`}
              aria-current={active(n.href) ? "page" : undefined}
            >
              {n.label}
            </Link>
          ))}
          <Link href="/book" className="btn btn-gold ml-2">Book Now</Link>
        </nav>
        <button className="p-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu" aria-expanded={open}>
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <nav className="border-t border-slate-100 px-4 pb-4 md:hidden" aria-label="Mobile">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 font-medium text-slate-700 hover:bg-slate-50">
              {n.label}
            </Link>
          ))}
          <Link href="/book" onClick={() => setOpen(false)} className="btn btn-gold mt-2 w-full">Book Now</Link>
        </nav>
      )}
    </header>
  );
}
