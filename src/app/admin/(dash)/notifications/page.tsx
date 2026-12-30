import Link from "next/link";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { Bell, CalendarCheck, CreditCard, Mail } from "lucide-react";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { visibleNotificationTypes } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { EmptyState, PageHeader, Pagination, param, parsePage } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ops/action-form";
import { markAllNotificationsReadAction, markNotificationReadAction, openNotificationAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";
export const metadata = { title: "Notifications" };

const PAGE_SIZE = 30;
const ICON = { booking: CalendarCheck, payment: CreditCard, contact: Mail } as Record<string, typeof Bell>;

export default async function NotificationsPage(props: PageProps<"/admin/notifications">) {
  const user = await requirePermission("notifications:view");
  const visible = inArray(notifications.type, visibleNotificationTypes(user.role));
  const sp = await props.searchParams;
  const unreadOnly = param(sp.filter) === "unread";
  const page = parsePage(sp.page);
  const where = unreadOnly ? and(visible, eq(notifications.read, false)) : visible;
  const [rows, [{ total }], [{ unread }]] = await Promise.all([
    db
      .select()
      .from(notifications)
      .where(where)
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(notifications).where(where),
    db.select({ unread: count() }).from(notifications).where(and(visible, eq(notifications.read, false))),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Notifications"
        description={`${unread} unread`}
        actions={
          unread > 0 && (
            <ActionButton action={markAllNotificationsReadAction} fields={{}} label="Mark all as read" className="btn btn-outline" pendingText="Marking…" />
          )
        }
      />
      <div className="mb-4 flex gap-1">
        {[
          ["All", "/admin/notifications", !unreadOnly],
          ["Unread", "/admin/notifications?filter=unread", unreadOnly],
        ].map(([label, href, active]) => (
          <Link
            key={label as string}
            href={href as string}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${active ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {label}
          </Link>
        ))}
      </div>
      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title={unreadOnly ? "You're all caught up" : "No notifications yet"} />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((n) => {
              const Icon = ICON[n.type] ?? Bell;
              return (
                <li key={n.id} className={`flex flex-wrap items-start gap-3 px-4 py-3 sm:flex-nowrap ${n.read ? "" : "bg-gold-100/40"}`}>
                  <span className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-gold-500" aria-label="Unread" />}
                      <span className={`text-sm ${n.read ? "text-slate-700" : "font-semibold text-navy-900"}`}>{n.title}</span>
                    </div>
                    {n.body && <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>}
                    <p className="mt-0.5 text-xs text-slate-400">
                      {formatDateTime(n.createdAt)} · {n.type}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {n.link && <ActionButton action={openNotificationAction} fields={{ id: n.id }} label="Open" className="btn btn-outline px-3 py-1.5 text-xs" />}
                    <ActionButton
                      action={markNotificationReadAction}
                      fields={{ id: n.id, read: n.read ? "false" : "true" }}
                      label={n.read ? "Mark unread" : "Mark read"}
                      className="btn btn-ghost px-3 py-1.5 text-xs"
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/notifications" params={{ filter: unreadOnly ? "unread" : undefined }} />
      </div>
    </>
  );
}
