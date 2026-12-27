import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { HeroVideo, type HeroClip } from "@/components/site/hero-video";

export interface Crumb {
  href?: string;
  label: string;
}

/** Descriptions for the built-in banner photos, used when a page has no alt text of its own. */
const DEFAULT_ALT: Record<string, string> = {
  "/images/site/stone-town-dhow.webp": "Zanzibar dhow sailing near Stone Town",
  "/images/site/stone-town-street.webp": "Street in Stone Town, Zanzibar",
  "/images/site/zanzibar.webp": "Zanzibar coastline",
  "/images/site/safari.webp": "Wildlife safari in Tanzania",
};

/** Inner-page banner: image, navy overlay, breadcrumb, title and intro. */
export function PageHero({
  title,
  intro,
  image = "/images/site/stone-town-dhow.webp",
  imageAlt,
  crumbs = [],
  eyebrow,
  clips,
  children,
}: {
  title: string;
  intro?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  crumbs?: Crumb[];
  eyebrow?: string;
  /** Background video clips; when given they replace the image. */
  clips?: HeroClip[];
  children?: React.ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-navy-900 text-white">
      {clips?.length ? (
        <HeroVideo clips={clips} />
      ) : (
        image && <Image src={image} alt={imageAlt || DEFAULT_ALT[image] || title} fill priority sizes="100vw" className="-z-10 object-cover opacity-40" />
      )}
      <div className={`absolute inset-0 -z-10 bg-gradient-to-r ${clips?.length ? "from-navy-950/90 via-navy-950/60 to-navy-950/20" : "from-navy-950/90 via-navy-900/70 to-navy-900/30"}`} />
      <div className="mx-auto max-w-7xl px-4 pt-8 pb-12 sm:px-6 sm:pt-12 sm:pb-16 lg:px-8">
        {crumbs.length > 0 && <Breadcrumbs crumbs={crumbs} />}
        {eyebrow && <p className="mt-6 text-sm font-semibold text-gold-400">{eyebrow}</p>}
        <h1 className={`${eyebrow ? "mt-1" : "mt-6"} max-w-3xl text-3xl leading-tight font-extrabold text-balance sm:text-5xl`}>
          {title}
        </h1>
        {intro && <p className="mt-4 max-w-2xl text-base text-navy-100 sm:text-lg">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export function Breadcrumbs({ crumbs, light = true }: { crumbs: Crumb[]; light?: boolean }) {
  const all: Crumb[] = [{ href: "/", label: "Home" }, ...crumbs];
  return (
    <nav aria-label="Breadcrumb">
      <ol className={`flex flex-wrap items-center gap-1 text-sm ${light ? "text-navy-100" : "text-slate-500"}`}>
        {all.map((c, i) => (
          <li key={i} className="inline-flex items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />}
            {c.href && i < all.length - 1 ? (
              <Link href={c.href} className={light ? "hover:text-white" : "hover:text-navy-900"}>
                {c.label}
              </Link>
            ) : (
              <span aria-current={i === all.length - 1 ? "page" : undefined} className={light ? "text-white" : "text-slate-700"}>
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
