import Link from "next/link";
import { gatewayLabel, resolveGateway } from "@/lib/gateway";
import { CheckCircle2, CircleDashed, FlaskConical } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/server/common";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";
import { ActionForm, PendingSubmit } from "@/components/admin/ops/action-form";
import { saveSettingsAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const SOCIALS = [
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["tiktok", "TikTok"],
  ["youtube", "YouTube"],
  ["tripadvisor", "Tripadvisor"],
  ["x", "X (Twitter)"],
] as const;

/** Presence-only check — never reveal values. */
function gatewayStatus() {
  const set = (k: string) => Boolean(process.env[k]?.trim());
  const pesapal = set("PESAPAL_CONSUMER_KEY") || set("PESAPAL_CONSUMER_SECRET") || !set("PAYGRID_API_KEY");
  const creds = pesapal ? ["PESAPAL_CONSUMER_KEY", "PESAPAL_CONSUMER_SECRET"] : ["PAYGRID_API_KEY", "PAYGRID_WEBHOOK_SECRET"];
  const present = creds.filter(set);
  return {
    mode: resolveGateway().mode,
    label: gatewayLabel(),
    partial: present.length > 0 && present.length < creds.length,
    items: [...creds, ...(pesapal ? ["PESAPAL_ENV"] : []), "CRON_SECRET"].map((k) => [k, set(k)] as const),
  };
}

function Input({ name, label, value, type = "text", hint }: { name: string; label: string; value: string | null | undefined; type?: string; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <input id={name} name={name} type={type} defaultValue={value ?? ""} className="input" />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Area({ name, label, value, hint }: { name: string; label: string; value: string; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <textarea id={name} name={name} rows={4} defaultValue={value} maxLength={8000} className="input" />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default async function SettingsPage() {
  await requirePermission("settings:edit");
  const s = await getSettings();
  const gateway = gatewayStatus();

  return (
    <>
      <PageHeader eyebrow="Administration" title="Settings" description="Company details and terms shown on the website, emails and payment pages." />
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <ActionForm action={saveSettingsAction} className="space-y-4" messagePosition="bottom">
          <Panel title="Company">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="companyName" label="Company name" value={s.companyName} />
              <Input name="tagline" label="Tagline" value={s.tagline} />
              <Input name="phone" label="Phone" value={s.phone} type="tel" />
              <Input name="whatsapp" label="WhatsApp number" value={s.whatsapp} type="tel" hint="International format, e.g. +255 7xx xxx xxx" />
              <Input name="email" label="General email" value={s.email} type="email" />
              <Input name="salesEmail" label="Sales / bookings email" value={s.salesEmail} type="email" />
              <Input name="officeHours" label="Office hours" value={s.officeHours} />
              <div className="sm:col-span-2">
                <Input name="address" label="Office address" value={s.address} />
              </div>
              <div className="sm:col-span-2">
                <Input name="mapUrl" label="Google Maps link" value={s.mapUrl} type="url" />
              </div>
            </div>
          </Panel>
          <Panel title="Social media">
            <div className="grid gap-4 sm:grid-cols-2">
              {SOCIALS.map(([k, label]) => (
                <Input key={k} name={`social_${k}`} label={label} value={s.socials?.[k]} type="url" />
              ))}
            </div>
          </Panel>
          <Panel title="Bookings & payments">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="currency" label="Default currency" value={s.currency} hint="3-letter code, e.g. USD" />
              <Input name="depositPercent" label="Deposit percent" value={String(s.depositPercent)} type="number" hint="0–100. Used for deposit payment links." />
            </div>
            <div className="mt-4 space-y-4">
              <Area name="bookingTerms" label="Booking terms" value={s.bookingTerms} hint="Shown on booking forms — prices are indicative until confirmed." />
              <Area name="paymentTerms" label="Payment terms" value={s.paymentTerms} />
              <Area name="cancellationPolicy" label="Cancellation policy" value={s.cancellationPolicy} />
            </div>
          </Panel>
          <div className="sticky bottom-0 z-10 -mx-1 flex justify-end bg-slate-50/90 px-1 py-3 backdrop-blur">
            <PendingSubmit>Save settings</PendingSubmit>
          </div>
        </ActionForm>

        <aside className="space-y-4">
          <Panel title="Online payments">
            <div className="flex items-center gap-2">
              {gateway.partial ? (
                <Badge tone="red">Incomplete configuration</Badge>
              ) : gateway.mode === "live" ? (
                <Badge tone="green">Live: {gateway.label}</Badge>
              ) : gateway.mode === "test" ? (
                <Badge tone="amber">Test mode: {gateway.label}</Badge>
              ) : (
                <Badge tone="red">Off: no live payment provider</Badge>
              )}
            </div>
            <ul className="mt-4 space-y-1.5 text-sm">
              {gateway.items.map(([k, ok]) => (
                <li key={k} className="flex items-center gap-2">
                  {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <CircleDashed className="h-4 w-4 text-slate-400" />}
                  <code className="text-xs text-slate-700">{k}</code>
                  <span className="ml-auto text-xs text-slate-500">{ok ? "set" : "not set"}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex gap-2 text-xs text-slate-500">
              <FlaskConical className="h-4 w-4 shrink-0" />
              Credentials are server environment variables and are never shown here. In test mode no real money is charged.
            </p>
          </Panel>
          <Panel title="Search Console & SEO">
            <div className="flex items-center gap-2">
              {s.googleSiteVerification ? (
                <Badge tone="green">Meta verification tag set</Badge>
              ) : (
                <Badge tone="gray">No meta tag set (DNS TXT also supported)</Badge>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Manage Google Search Console verification, URL redirects and sitemap tools in the SEO section.
            </p>
            <Link href="/admin/seo" className="btn btn-outline mt-3 w-full text-xs">
              Open SEO &amp; Redirects
            </Link>
          </Panel>
        </aside>
      </div>
    </>
  );
}
