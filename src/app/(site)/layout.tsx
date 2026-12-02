import { getSettings } from "@/lib/server/common";
import { whatsappLink } from "@/lib/format";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { WhatsAppIcon } from "@/components/site/whatsapp-icon";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const wa = whatsappLink(s.whatsapp, "Hello WiseAfrica, I'd like to ask about a tour.");
  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-lg bg-gold-500 px-4 py-2 font-semibold text-navy-900 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteHeader phone={s.phone} email={s.email} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter s={s} />
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with us on WhatsApp"
          className="fixed right-4 bottom-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-whatsapp text-white shadow-lg ring-4 ring-white/60 transition hover:scale-105 sm:right-5 sm:bottom-5"
        >
          <WhatsAppIcon className="h-7 w-7" />
        </a>
      )}
    </>
  );
}
