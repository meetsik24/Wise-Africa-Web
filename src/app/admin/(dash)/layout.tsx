import { Suspense } from "react";
import { and, count, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { can, ROLE_LABEL, ROLE_PERMISSIONS, visibleNotificationTypes } from "@/lib/permissions";
import { logoutAction } from "@/lib/actions/auth";
import { AdminSidebar } from "@/components/admin/sidebar";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser();
  const unread = can(user.role, "notifications:view")
    ? (await db.select({ n: count() }).from(notifications).where(and(eq(notifications.read, false), inArray(notifications.type, visibleNotificationTypes(user.role)))))[0].n
    : 0;
  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <Suspense fallback={<div className="hidden lg:block lg:w-64 lg:shrink-0 lg:bg-navy-900" />}>
        <AdminSidebar
          permissions={ROLE_PERMISSIONS[user.role]}
          user={{ name: user.name, roleLabel: ROLE_LABEL[user.role] }}
          unread={unread}
          logout={logoutAction}
        />
      </Suspense>
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
