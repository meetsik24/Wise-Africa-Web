import Link from "next/link";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/db";
import { contactMessages } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { Badge, EmptyState, PageHeader, Pagination, param, parsePage } from "@/components/admin/ui";
import { likeTerm } from "@/components/admin/ops/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };

const PAGE_SIZE = 25;

export default async function MessagesPage(props: PageProps<"/admin/messages">) {
  await requirePermission("messages:view");
  const sp = await props.searchParams;
  const filter = param(sp.filter) ?? "open";
  const q = param(sp.q)?.slice(0, 100);
  const page = parsePage(sp.page);
  const where = and(
    filter === "open" ? eq(contactMessages.handled, false) : filter === "handled" ? eq(contactMessages.handled, true) : undefined,
    q
      ? or(
          ilike(contactMessages.name, likeTerm(q)),
          ilike(contactMessages.email, likeTerm(q)),
          ilike(contactMessages.subject, likeTerm(q)),
          ilike(contactMessages.message, likeTerm(q)),
        )
      : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(contactMessages)
      .where(where)
      .orderBy(desc(contactMessages.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(contactMessages).where(where),
  ]);

  return (
    <>
      <PageHeader eyebrow="Inbox" title="Messages" description="Contact form messages from the website." />
      <form method="get" className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex gap-1">
          {(["open", "handled", "all"] as const).map((f) => (
            <Link
              key={f}
              href={`/admin/messages?filter=${f}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold capitalize ${filter === f ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {f}
            </Link>
          ))}
        </div>
        <input type="hidden" name="filter" value={filter} />
        <label htmlFor="q" className="sr-only">
          Search messages
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="Search name, email, subject…" className="input sm:ml-auto sm:max-w-xs" />
        <button className="btn btn-outline">Search</button>
      </form>
      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No messages" />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/messages/${m.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-slate-50 sm:flex-row sm:items-center sm:gap-4">
                  <div className="w-48 shrink-0">
                    <div className={`truncate text-sm ${m.handled ? "text-slate-700" : "font-semibold text-navy-900"}`}>{m.name}</div>
                    <div className="truncate text-xs text-slate-500">{m.email}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800">{m.subject || "(no subject)"}</div>
                    <div className="truncate text-xs text-slate-500">{m.message}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
                    {m.handled ? <Badge tone="green">Handled</Badge> : <Badge tone="amber">Open</Badge>}
                    {formatDateTime(m.createdAt)}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/messages" params={{ filter, q }} />
      </div>
    </>
  );
}
