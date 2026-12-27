import { ExternalLink } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getSiteText } from "@/lib/server/common";
import { saveSiteTextAction } from "@/lib/actions/cms";
import { SITE_TEXT_GROUPS, SITE_TEXT_MAX } from "@/lib/site-text";
import { PageHeader, Panel } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/ops/action-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Page Text" };

export default async function AdminPageTextPage() {
  await requirePermission("content:publish");
  const text = await getSiteText();

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Page Text"
        description="Section headings and wording on the core website pages. Main headings, intros and SEO fields are under All Pages & SEO. Clear a field to go back to the original wording."
      />
      <ActionForm action={saveSiteTextAction} className="space-y-6" submitLabel="Save page text" pendingText="Saving…">
        {SITE_TEXT_GROUPS.map((g) => (
          <Panel
            key={g.title}
            title={g.title}
            actions={
              <a href={g.path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-ocean-600 hover:underline">
                View page <ExternalLink className="h-3 w-3" />
              </a>
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              {g.fields.map(([key, f]) => (
                <div key={key} className={f.type === "lines" ? "md:col-span-2" : undefined}>
                  <label className="label" htmlFor={key}>
                    {f.label}
                  </label>
                  {f.type === "area" || f.type === "lines" ? (
                    <textarea id={key} name={key} rows={f.type === "lines" ? 7 : 3} maxLength={SITE_TEXT_MAX} defaultValue={text[key]} className="input" />
                  ) : (
                    <input id={key} name={key} maxLength={SITE_TEXT_MAX} defaultValue={text[key]} className="input" />
                  )}
                  {f.hint && <p className="mt-1 text-xs text-slate-500">{f.hint}</p>}
                </div>
              ))}
            </div>
          </Panel>
        ))}
      </ActionForm>
    </>
  );
}
