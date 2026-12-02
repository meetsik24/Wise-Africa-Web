import Link from "next/link";
import { and, asc, count, desc, eq, gte, ilike, lt } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { EmptyState, PageHeader, Pagination, Table, param, parsePage } from "@/components/admin/ui";
import { addDaysISO, eatStart, isoOrUndefined, likeTerm } from "@/components/admin/ops/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

const ENTITY_LINK: Record<string, string> = {
  booking: "/admin/bookings/",
  customer: "/admin/customers/",
  package: "/admin/packages/",
  contact_message: "/admin/messages/",
};

function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") return v.length > 140 ? v.slice(0, 140) + "…" : v;
  const s = JSON.stringify(v);
  return s.length > 140 ? s.slice(0, 140) + "…" : s;
}

function isChangeMap(d: unknown): d is Record<string, [unknown, unknown]> {
  return (
    !!d &&
    typeof d === "object" &&
    !Array.isArray(d) &&
    Object.values(d as object).length > 0 &&
    Object.values(d as object).every((v) => Array.isArray(v) && v.length === 2)
  );
}

function Diff({ diff }: { diff: unknown }) {
  if (diff === null || diff === undefined) return <span className="text-slate-400">—</span>;
  if (isChangeMap(diff)) {
    return (
      <table className="text-xs">
        <tbody>
          {Object.entries(diff).map(([k, [a, b]]) => (
            <tr key={k} className="align-top">
              <td className="pr-2 font-semibold text-slate-600">{k}</td>
              <td className="pr-1 text-red-700 line-through decoration-red-300">{show(a)}</td>
              <td className="pr-1 text-slate-400">→</td>
              <td className="text-emerald-700">{show(b)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const json = JSON.stringify(diff, null, 2);
  if (json.length < 80) return <code className="text-xs break-all text-slate-600">{json.replace(/\s+/g, " ")}</code>;
  return (
    <details>
      <summary className="cursor-pointer text-xs text-ocean-600">View details</summary>
      <pre className="mt-1 max-h-64 max-w-md overflow-auto rounded bg-slate-900 p-2 text-[11px] text-slate-100">{json}</pre>
    </details>
  );
}

export default async function AuditPage(props: PageProps<"/admin/audit">) {
  await requirePermission("audit:view");
  const sp = await props.searchParams;
  const userId = param(sp.user);
  const entity = param(sp.entity);
  const action = param(sp.action)?.slice(0, 80);
  const from = isoOrUndefined(param(sp.from));
  const to = isoOrUndefined(param(sp.to));
  const page = parsePage(sp.page);

  const where = and(
    userId && /^\d+$/.test(userId) ? eq(auditLogs.userId, Number(userId)) : undefined,
    entity ? eq(auditLogs.entity, entity) : undefined,
    action ? ilike(auditLogs.action, likeTerm(action)) : undefined,
    from ? gte(auditLogs.createdAt, eatStart(from)) : undefined,
    to ? lt(auditLogs.createdAt, eatStart(addDaysISO(to, 1))) : undefined,
  );

  const [rows, [{ total }], staff, entities] = await Promise.all([
    db
      .select({ a: auditLogs, userName: users.name })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(where)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(auditLogs).where(where),
    db.select({ id: users.id, name: users.name }).from(users).orderBy(asc(users.name)),
    db.selectDistinct({ entity: auditLogs.entity }).from(auditLogs).orderBy(asc(auditLogs.entity)),
  ]);
  const params = { user: userId, entity, action, from, to };
  const hasFilters = Object.values(params).some(Boolean);

  return (
    <>
      <PageHeader eyebrow="Administration" title="Audit log" description="Every staff action, sign-in and data change." />
      <form method="get" className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <select name="user" defaultValue={userId ?? ""} className="input" aria-label="User">
          <option value="">All users</option>
          {staff.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select name="entity" defaultValue={entity ?? ""} className="input" aria-label="Entity">
          <option value="">All entities</option>
          {entities.map((e) => (
            <option key={e.entity} value={e.entity}>
              {e.entity}
            </option>
          ))}
        </select>
        <input name="action" defaultValue={action} placeholder="Action, e.g. booking.status" className="input" aria-label="Action" />
        <input type="date" name="from" defaultValue={from} className="input" aria-label="From date" />
        <input type="date" name="to" defaultValue={to} className="input" aria-label="To date" />
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1">Filter</button>
          {hasFilters && (
            <Link href="/admin/audit" className="btn btn-ghost">
              Clear
            </Link>
          )}
        </div>
      </form>
      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title="No audit entries" />
          </div>
        ) : (
          <Table head={["When", "User", "Action", "Entity", "Changes", "IP"]}>
            {rows.map(({ a, userName }) => (
              <tr key={a.id} className="align-top">
                <td className="px-4 py-3 text-xs whitespace-nowrap text-slate-600">{formatDateTime(a.createdAt)}</td>
                <td className="px-4 py-3 text-sm whitespace-nowrap">{userName ?? <span className="text-slate-400">System</span>}</td>
                <td className="px-4 py-3">
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-navy-800">{a.action}</code>
                </td>
                <td className="px-4 py-3 text-xs whitespace-nowrap">
                  {a.entity}
                  {a.entityId &&
                    (ENTITY_LINK[a.entity] && /^\d+$/.test(a.entityId) ? (
                      <Link href={`${ENTITY_LINK[a.entity]}${a.entityId}`} className="ml-1 text-ocean-600 hover:underline">
                        #{a.entityId}
                      </Link>
                    ) : (
                      <span className="ml-1 text-slate-500">#{a.entityId}</span>
                    ))}
                </td>
                <td className="max-w-lg px-4 py-3">
                  <Diff diff={a.diff} />
                </td>
                <td className="px-4 py-3 text-xs text-slate-400">{a.ip ?? ""}</td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/audit" params={params} />
      </div>
    </>
  );
}
