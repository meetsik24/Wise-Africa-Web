import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Check, Compass, HeartHandshake, Leaf, MapPinned, Mountain, Palmtree, Users, Building2, Landmark } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "WiseAfrica Travel & Tours is a locally owned Tanzanian tour company based in Zanzibar and Arusha, arranging Zanzibar tours, wildlife safaris and tailor-made trips.",
  alternates: { canonical: "/about" },
  openGraph: { title: "About WiseAfrica Travel & Tours", url: "/about", images: ["/images/legacy/carousel-3.jpg"] },
};

const OFFER = [
  { icon: Palmtree, label: "Zanzibar beach holidays" },
  { icon: Compass, label: "Tanzania wildlife safaris" },
  { icon: Mountain, label: "Kilimanjaro & Mount Meru treks" },
  { icon: Landmark, label: "Cultural & historical tours" },
  { icon: Building2, label: "Corporate & group travel" },
  { icon: HeartHandshake, label: "Honeymoon & romantic getaways" },
];

const WHY = [
  { icon: MapPinned, title: "Local expertise", text: "Our team is Tanzanian. We live here, and we know the islands and the parks." },
  { icon: Compass, title: "Tailor-made itineraries", text: "From luxury escapes to adventurous safaris, each trip is shaped around you." },
  { icon: Leaf, title: "Responsible tourism", text: "We support local communities and favour eco-friendly travel." },
  {
    icon: Users,
    title: "Travellers from around the world",
    text: "We welcome guests from Europe, the Middle East, North America and beyond, with reliable service and fast communication.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="Who we are"
        title="About WiseAfrica Travel & Tours"
        intro="A locally owned and operated travel company in Tanzania, with a passion for sharing East Africa."
        crumbs={[{ label: "About" }]}
      />

      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:px-8 lg:py-24">
        <div>
          <p className="font-script text-2xl text-ocean-600">Karibu</p>
          <h2 className="mt-1 text-3xl font-bold text-navy-900 sm:text-4xl">Your gateway to Tanzania and Zanzibar</h2>
          <div className="mt-5 space-y-4 leading-relaxed text-slate-600">
            <p>
              We are based in Zanzibar and Arusha, Tanzania. We specialise in tailor-made safaris, beach escapes and
              cultural experiences — from Zanzibar&apos;s beaches and sandbanks to the Serengeti and the slopes of
              Kilimanjaro.
            </p>
            <p>
              Our aim is to create personalised experiences designed to inspire, educate and connect. We handle everything,
              from airport transfers and accommodation to permits and private guides, so you can simply enjoy the journey.
            </p>
          </div>
          <blockquote className="mt-8 border-l-4 border-gold-500 pl-5">
            <p className="text-lg font-medium text-navy-900">
              “To offer meaningful and memorable African travel experiences, built on trust, transparency, and local
              knowledge — while creating sustainable opportunities for our communities.”
            </p>
            <footer className="mt-2 text-sm font-semibold text-slate-500">Our mission</footer>
          </blockquote>
        </div>
        <div className="relative">
          <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-navy-50 sm:aspect-[4/3] lg:aspect-[4/5]">
            <Image src="/images/legacy/carousel-3.jpg" alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
          </div>
          <div className="absolute -bottom-6 left-6 rounded-2xl bg-navy-900 px-6 py-4 text-white shadow-xl">
            <p className="text-xs tracking-wider text-navy-100 uppercase">Based in</p>
            <p className="font-display text-xl font-bold text-gold-500">Zanzibar &amp; Arusha</p>
          </div>
        </div>
      </section>

      <section className="bg-sand-50 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-navy-900">Why choose us</h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WHY.map((w) => (
              <li key={w.title} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                <w.icon className="h-7 w-7 text-ocean-600" aria-hidden="true" />
                <h3 className="mt-4 font-bold text-navy-900">{w.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{w.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-3xl font-bold text-navy-900">What we offer</h2>
            <p className="mt-3 text-slate-600">
              Zanzibar day tours and Tanzania safaris are listed on this website with prices. For everything else, tell us
              what you have in mind and we will put together a quotation.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/zanzibar-tours" className="btn btn-gold">Zanzibar Tours</Link>
              <Link href="/safaris" className="btn btn-primary">Safaris</Link>
              <Link href="/contact" className="btn btn-outline">Ask for a quote</Link>
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {OFFER.map((o) => (
              <li key={o.label} className="flex items-center gap-3 rounded-xl border border-slate-200 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
                  <o.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-medium text-slate-800">{o.label}</span>
                <Check className="ml-auto h-4 w-4 text-emerald-600" aria-hidden="true" />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
