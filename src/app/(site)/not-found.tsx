import Link from "next/link";
import { Compass } from "lucide-react";

export default function SiteNotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center sm:py-32">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gold-100 text-navy-900">
        <Compass className="h-8 w-8" aria-hidden="true" />
      </span>
      <p className="mt-6 text-sm font-semibold text-ocean-600">Pole sana</p>
      <h1 className="mt-1 text-3xl font-extrabold text-navy-900 sm:text-4xl">We couldn&apos;t find that page</h1>
      <p className="mt-3 text-slate-600">
        The tour or page you are looking for may have moved or is no longer offered. Try one of these instead:
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/zanzibar-tours" className="btn btn-gold px-5 py-3">
          Zanzibar Tours
        </Link>
        <Link href="/safaris" className="btn btn-primary px-5 py-3">
          Safaris
        </Link>
        <Link href="/contact" className="btn btn-outline px-5 py-3">
          Contact us
        </Link>
      </div>
    </div>
  );
}
