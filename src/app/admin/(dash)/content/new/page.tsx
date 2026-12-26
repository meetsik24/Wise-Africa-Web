import Link from "next/link";
import type { ContentKind } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { listInternalLinkTargets } from "@/lib/server/cms";
import { CONTENT_KINDS } from "@/lib/cms";
import { PageHeader } from "@/components/admin/ui";
import { ContentEditor } from "@/components/admin/cms/content-editor";
import { Toaster } from "@/components/admin/catalog/toast";

export const dynamic = "force-dynamic";
export const metadata = { title: "New content page" };

export default async function NewContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("content:edit");
  const [sp, linkTargets] = await Promise.all([searchParams, listInternalLinkTargets()]);
  const defaultKind: ContentKind =
    typeof sp.kind === "string" && (CONTENT_KINDS as readonly string[]).includes(sp.kind) ? (sp.kind as ContentKind) : "blog";
  const defaultSlug = typeof sp.slug === "string" ? sp.slug : "";

  return (
    <>
      <PageHeader
        eyebrow="Content & Pages"
        title="New content page"
        description="Write a blog article, destination guide, custom landing page, or core website page override."
        actions={
          <Link href="/admin/content" className="btn btn-outline">
            Back to content
          </Link>
        }
      />
      <ContentEditor
        page={null}
        defaultKind={defaultKind}
        defaultSlug={defaultSlug}
        canPublish={can(user.role, "content:publish")}
        canDelete={false}
        linkTargets={linkTargets}
      />
      <Toaster />
    </>
  );
}
