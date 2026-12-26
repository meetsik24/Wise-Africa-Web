import Link from "next/link";
import { Copy, Plus } from "lucide-react";
import type { ContentKind } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listAllContentPages } from "@/lib/server/cms";
import { duplicateContentPageAction, setContentStatusAction } from "@/lib/actions/cms";
import {
  CONTENT_KINDS,
  CONTENT_KIND_LABEL,
  CONTENT_STATUS_LABEL,
  CORE_SITE_PAGES,
  contentPublicPath,
} from "@/lib/cms";
import { formatDate } from "@/lib/format";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/admin/ui";
import { InlineActionForm } from "@/components/admin/catalog/action-dialog";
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
  const kindParam =
    typeof sp.kind === "string" && (CONTENT_KINDS as readonly string[]).includes(sp.kind)
      ? (sp.kind as ContentKind)
      : undefined;
  const allPages = await listAllContentPages();
  const pages = kindParam ? allPages.filter((p) => p.kind === kindParam) : allPages;
  const canEdit = can(user.role, "content:edit");
  const canPublish = can(user.role, "content:publish");
  const coreOverrides = new Map(allPages.filter((p) => p.kind === "site_page").map((p) => [p.slug, p]));

  const counts = {
    blog: allPages.filter((p) => p.kind === "blog").length,
    destination: allPages.filter((p) => p.kind === "destination").length,
    landing: allPages.filter((p) => p.kind === "landing").length,
    site_page: coreOverrides.size,
  };

  const pageTitle =
    kindParam === "blog"
      ? "Blog Posts"
      : kindParam === "destination"
        ? "Destination Pages"
        : kindParam === "landing"
          ? "Landing Pages"
          : kindParam === "site_page"
            ? "Core Website Pages"
            : "Content & Pages";

  const publishedEntries = pages.filter((p) => p.kind !== "site_page");

  return (
    <>
      <PageHeader
        eyebrow="SEO & CMS"
        title={pageTitle}
        description="Write and publish blog articles, destination guides, custom SEO landing pages, and edit SEO/copy on core website pages."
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
          All ({allPages.length})
        </Link>
        {CONTENT_KINDS.map((k) => (
          <Link
            key={k}
            href={`/admin/content?kind=${k}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${kindParam === k ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-navy-900"}`}
          >
            {CONTENT_KIND_LABEL[k]}s ({counts[k]})
          </Link>
        ))}
      </div>

      {/* Blog posts, Destination pages, and Landing pages FIRST */}
      {kindParam !== "site_page" && (
        <Panel
          className="mb-6"
          title={kindParam ? `${CONTENT_KIND_LABEL[kindParam]}s (${publishedEntries.length})` : `Blog posts, destinations & landing pages (${publishedEntries.length})`}
          actions={
            canEdit && kindParam ? (
              <Link href={`/admin/content/new?kind=${kindParam}`} className="btn btn-primary text-xs">
                <Plus className="h-3.5 w-3.5" /> New {CONTENT_KIND_LABEL[kindParam].toLowerCase()}
              </Link>
            ) : undefined
          }
        >
          {publishedEntries.length === 0 ? (
            <EmptyState title={`No ${kindParam ? CONTENT_KIND_LABEL[kindParam].toLowerCase() + "s" : "articles or pages"} yet`}>
              Click &ldquo;New blog post&rdquo;, &ldquo;New destination&rdquo;, or &ldquo;New landing page&rdquo; above to publish SEO content.
            </EmptyState>
          ) : (
            <ul className="-my-3 divide-y divide-slate-100">
              {publishedEntries.map((p) => {
                const url = contentPublicPath(p.kind, p.slug);
                return (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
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
                        {p.authorName ? ` · ${p.authorName}` : ""}
                        {p.metaTitle ? ` · Meta: ${p.metaTitle}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.status === "published" && (
                        <Link href={url} target="_blank" className="btn btn-ghost text-xs">
                          View ↗
                        </Link>
                      )}
                      {canEdit && canPublish && p.status !== "published" && (
                        <InlineActionForm action={setContentStatusAction} fields={{ id: p.id, status: "published" }}>
                          <button className="btn btn-outline text-xs text-emerald-700">Publish</button>
                        </InlineActionForm>
                      )}
                      {canEdit && p.status === "published" && (
                        <InlineActionForm action={setContentStatusAction} fields={{ id: p.id, status: "draft" }}>
                          <button className="btn btn-ghost text-xs">Unpublish</button>
                        </InlineActionForm>
                      )}
                      {canEdit && (
                        <InlineActionForm action={duplicateContentPageAction} fields={{ id: p.id }}>
                          <button className="btn btn-ghost px-2 text-xs" title="Duplicate as draft" aria-label={`Duplicate ${p.title}`}>
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </InlineActionForm>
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

      {/* Core website page overrides */}
      {(!kindParam || kindParam === "site_page") && (
        <Panel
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
      <Toaster />
    </>
  );
}
