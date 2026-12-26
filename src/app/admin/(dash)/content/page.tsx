import Link from "next/link";
import { Plus } from "lucide-react";
import type { ContentKind } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listAllContentPages } from "@/lib/server/cms";
import {
  CONTENT_KINDS,
  CONTENT_KIND_LABEL,
  CONTENT_STATUS_LABEL,
  CORE_SITE_PAGES,
  contentPublicPath,
} from "@/lib/cms";
import { formatDate } from "@/lib/format";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/admin/ui";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "Content & Pages" };

const STATUS_TONE = {
  published: "green",
  draft: "amber",
  archived: "gray",
} as const;

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("content:view");
  const sp = await searchParams;
  const kindParam = typeof sp.kind === "string" && (CONTENT_KINDS as readonly string[]).includes(sp.kind) ? (sp.kind as ContentKind) : undefined;
  const pages = await listAllContentPages(kindParam);
  const canEdit = can(user.role, "content:edit");
  const coreOverrides = new Map(pages.filter((p) => p.kind === "site_page").map((p) => [p.slug, p]));

  return (
    <>
      <PageHeader
        eyebrow="SEO & CMS"
        title="Content & Pages"
        description="Create and publish blog posts, destination pages, custom SEO landing pages, and customize copy/SEO on core website pages."
        actions={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/content/new?kind=blog" className="btn btn-primary">
                <Plus className="h-4 w-4" /> New blog post
              </Link>
              <Link href="/admin/content/new?kind=destination" className="btn btn-outline">
                <Plus className="h-4 w-4" /> New destination
              </Link>
              <Link href="/admin/content/new?kind=landing" className="btn btn-outline">
                <Plus className="h-4 w-4" /> New landing page
              </Link>
            </div>
          ) : undefined
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        <Link
          href="/admin/content"
          className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${!kindParam ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-navy-900"}`}
        >
          All
        </Link>
        {CONTENT_KINDS.map((k) => (
          <Link
            key={k}
            href={`/admin/content?kind=${k}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${kindParam === k ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-navy-900"}`}
          >
            {CONTENT_KIND_LABEL[k]}s
          </Link>
        ))}
      </div>

      {(!kindParam || kindParam === "site_page") && (
        <Panel
          className="mb-6"
          title="Core website pages (editable SEO & copy)"
          description="Override meta titles, meta descriptions, H1 headings, intro text, hero images, and extra content blocks on existing site pages."
        >
          <ul className="-my-3 divide-y divide-slate-100">
            {CORE_SITE_PAGES.map((c) => {
              const existing = coreOverrides.get(c.slug);
              return (
                <li key={c.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy-900">{c.label}</span>
                      <span className="text-xs text-slate-400">{c.path}</span>
                      {existing ? (
                        <Badge tone={STATUS_TONE[existing.status]}>Customized ({CONTENT_STATUS_LABEL[existing.status]})</Badge>
                      ) : (
                        <Badge tone="gray">Default copy</Badge>
                      )}
                    </div>
                    {existing?.metaTitle && <p className="mt-0.5 text-xs text-slate-500">Meta title: {existing.metaTitle}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={c.path} target="_blank" className="btn btn-ghost text-xs">
                      View ↗
                    </Link>
                    {canEdit && (
                      <Link
                        href={existing ? `/admin/content/${existing.id}` : `/admin/content/new?kind=site_page&slug=${c.slug}`}
                        className="btn btn-outline text-xs"
                      >
                        {existing ? "Edit SEO & copy" : "Customize"}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {kindParam !== "site_page" && (
        <Panel title={kindParam ? `${CONTENT_KIND_LABEL[kindParam]}s` : "Blog posts, destination pages & landing pages"}>
          {pages.filter((p) => p.kind !== "site_page").length === 0 ? (
            <EmptyState title="No pages created yet">
              Use the buttons above to publish SEO blog posts, destination guides, or custom landing pages.
            </EmptyState>
          ) : (
            <ul className="-my-3 divide-y divide-slate-100">
              {pages
                .filter((p) => p.kind !== "site_page")
                .map((p) => {
                  const url = contentPublicPath(p.kind, p.slug);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/admin/content/${p.id}`} className="font-semibold text-navy-900 hover:underline">
                            {p.title}
                          </Link>
                          <Badge tone="blue">{CONTENT_KIND_LABEL[p.kind]}</Badge>
                          <Badge tone={STATUS_TONE[p.status]}>{CONTENT_STATUS_LABEL[p.status]}</Badge>
                          <span className="text-xs text-slate-400">{url}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Updated {formatDate(p.updatedAt)}
                          {p.metaTitle ? ` · Meta: ${p.metaTitle}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {p.status === "published" && (
                          <Link href={url} target="_blank" className="btn btn-ghost text-xs">
                            View ↗
                          </Link>
                        )}
                        {canEdit && (
                          <Link href={`/admin/content/${p.id}`} className="btn btn-outline text-xs">
                            Edit
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </Panel>
      )}
      <Toaster />
    </>
  );
}
