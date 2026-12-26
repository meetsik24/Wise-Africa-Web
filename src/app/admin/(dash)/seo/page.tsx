import { CheckCircle2, ExternalLink } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSettings } from "@/lib/server/common";
import { listAllRedirects } from "@/lib/server/cms";
import { saveSeoSettingsAction } from "@/lib/actions/cms";
import { Badge, EmptyState, PageHeader, Panel, Table } from "@/components/admin/ui";
import { ActionForm, PendingSubmit } from "@/components/admin/ops/action-form";
import { NewRedirectButton, RedirectActions } from "@/components/admin/cms/seo-manager";
import { Toaster } from "@/components/admin/catalog/toast";
import { absoluteUrl } from "@/components/site/site-utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "SEO & Redirects" };

export default async function AdminSeoPage() {
  const user = await requirePermission("redirects:edit");
  const [settings, rules] = await Promise.all([getSettings(), listAllRedirects()]);
  const canEditGsc = can(user.role, "seo:settings");
  const sitemapUrl = absoluteUrl("/sitemap.xml");
  const robotsUrl = absoluteUrl("/robots.txt");

  return (
    <>
      <PageHeader
        eyebrow="Search optimization"
        title="SEO, Search Console & Redirects"
        description="Verify Google Search Console, submit your live XML sitemap, and manage URL redirects when slugs change."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Google Search Console verification"
          description="Verify via HTML meta tag below, or add the Google-provided DNS TXT record at your domain registrar (no code change needed)."
        >
          {settings.googleSiteVerification ? (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Active meta tag: <code className="text-xs">{settings.googleSiteVerification}</code>
              </span>
            </div>
          ) : (
            <p className="mb-4 text-sm text-slate-600">
              No HTML meta verification token is saved yet. Paste either the token value or the full{" "}
              <code className="rounded bg-slate-100 px-1 text-xs">&lt;meta name=&quot;google-site-verification&quot; content=&quot;...&quot; /&gt;</code> tag from Search Console.
            </p>
          )}
          {canEditGsc && (
            <ActionForm action={saveSeoSettingsAction} className="space-y-3">
              <div>
                <label className="label" htmlFor="gsc-token">
                  Google site verification token
                </label>
                <input
                  id="gsc-token"
                  name="googleSiteVerification"
                  defaultValue={settings.googleSiteVerification ?? ""}
                  placeholder="e.g. abc123XYZ... or full <meta> tag"
                  className="input font-mono text-sm"
                />
                <p className="mt-1 text-xs text-slate-500">Leave blank and save to remove the meta tag (recommended if using DNS TXT verification).</p>
              </div>
              <PendingSubmit pendingText="Saving…">Save verification tag</PendingSubmit>
            </ActionForm>
          )}
        </Panel>

        <Panel
          title="XML Sitemap & crawling"
          description="Dynamically generated from published tours, safaris, categories, services, blog posts, destinations, and landing pages."
        >
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-semibold text-slate-500">XML Sitemap URL (submit in Search Console)</dt>
              <dd className="mt-1 flex items-center gap-2">
                <code className="rounded bg-slate-100 px-2 py-1 text-xs text-navy-900">{sitemapUrl}</code>
                <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-ocean-600 hover:underline">
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Robots.txt</dt>
              <dd className="mt-1 flex items-center gap-2">
                <code className="rounded bg-slate-100 px-2 py-1 text-xs text-navy-900">{robotsUrl}</code>
                <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-ocean-600 hover:underline">
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              <strong>Workflow:</strong> Publish or edit any tour, service, blog post, destination or landing page — it appears in{" "}
              <code>/sitemap.xml</code> immediately with an updated <code>lastmod</code> date. Admin, API and checkout routes are blocked from indexing via{" "}
              <code>robots.txt</code> and <code>X-Robots-Tag: noindex</code>.
            </div>
          </dl>
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title={`URL Redirects (${rules.length})`}
        description="Automatic 301 redirects are created whenever an existing tour, category, service, or CMS page slug changes. You can also add custom redirects."
        actions={<NewRedirectButton />}
      >
        {rules.length === 0 ? (
          <EmptyState title="No redirects yet">
            When you change a page or tour URL slug, a 301 redirect is added here automatically so search rankings and bookmarks stay intact.
          </EmptyState>
        ) : (
          <div className="-m-5">
            <Table head={["From path", "To destination", "Type", "Status", "Note", ""]}>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-800">{r.fromPath}</td>
                  <td className="px-4 py-3 font-mono text-xs text-navy-800">{r.toPath}</td>
                  <td className="px-4 py-3">
                    <Badge tone={r.statusCode === 301 ? "blue" : "amber"}>{r.statusCode}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={r.active ? "green" : "gray"}>{r.active ? "Active" : "Paused"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{r.note ?? "—"}</td>
                  <td className="px-4 py-3">
                    <RedirectActions rule={r} />
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        )}
      </Panel>
      <Toaster />
    </>
  );
}
