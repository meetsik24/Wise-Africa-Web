import Link from "next/link";
import { randomBytes } from "node:crypto";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { roleEnum, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { ROLE_LABEL, ROLE_PERMISSIONS } from "@/lib/permissions";
import { formatDateTime } from "@/lib/format";
import { Badge, PageHeader, Panel, Table } from "@/components/admin/ui";
import { ActionButton, ActionForm, PendingSubmit } from "@/components/admin/ops/action-form";
import { changeRoleAction, createStaffAction, resetStaffPasswordAction, setStaffActiveAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff" };

function tempPassword() {
  return `${randomBytes(9).toString("base64url")}7a`;
}

const ROLE_HELP: Record<string, string> = {
  super_admin: "Everything, including staff and settings",
  manager: "All operations, content, SEO, reports and audit log; no staff/settings",
  seo_editor: "Tours, categories, services, blog/destination/landing pages, SEO & redirects (no bookings/payments/CRM)",
  sales: "Bookings, customers, payment links, messages",
  accountant: "Payments, refunds, price confirmation, reports",
  operations: "Bookings, calendar, messages",
};

export default async function StaffPage() {
  const me = await requirePermission("staff:manage");
  const list = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.active), asc(users.name));
  const roles = roleEnum.enumValues;

  return (
    <>
      <PageHeader eyebrow="Administration" title="Staff" description="Create staff accounts, set roles and control access. Changes sign the user out." />
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="card overflow-hidden">
          <Table head={["Staff member", "Role", "Status", "Last sign-in", "Actions"]}>
            {list.map((u) => {
              const self = u.id === me.id;
              return (
                <tr key={u.id} className={u.active ? "" : "bg-slate-50 text-slate-400"}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-800">
                      {u.name} {self && <Badge tone="blue">You</Badge>}
                    </div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    {self ? (
                      <Badge tone="purple">{ROLE_LABEL[u.role]}</Badge>
                    ) : (
                      <ActionForm action={changeRoleAction} className="flex items-center gap-1.5">
                        <input type="hidden" name="id" value={u.id} />
                        <label htmlFor={`role-${u.id}`} className="sr-only">
                          Role
                        </label>
                        <select id={`role-${u.id}`} name="role" defaultValue={u.role} className="input w-36 py-1.5">
                          {roles.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </select>
                        <PendingSubmit className="btn btn-outline px-2 py-1.5 text-xs" pendingText="…">
                          Set
                        </PendingSubmit>
                      </ActionForm>
                    )}
                  </td>
                  <td className="px-4 py-3">{u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}</td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}</td>
                  <td className="px-4 py-3">
                    {self ? (
                      <Link href="/admin/account" className="text-xs text-navy-700 hover:underline">Change my password</Link>
                    ) : (
                      <div className="flex flex-wrap items-start gap-2">
                        <ActionButton
                          action={setStaffActiveAction}
                          fields={{ id: u.id, active: u.active ? "false" : "true" }}
                          label={u.active ? "Deactivate" : "Reactivate"}
                          className={u.active ? "btn btn-outline px-2 py-1.5 text-xs text-red-700" : "btn btn-outline px-2 py-1.5 text-xs"}
                          confirm={u.active ? `Deactivate ${u.name}? They will be signed out immediately.` : undefined}
                        />
                        <details>
                          <summary className="btn btn-outline cursor-pointer list-none px-2 py-1.5 text-xs">Reset password</summary>
                          <ActionForm
                            action={resetStaffPasswordAction}
                            className="mt-2 w-64 space-y-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm"
                          >
                            <input type="hidden" name="id" value={u.id} />
                            <label className="label" htmlFor={`pw-${u.id}`}>
                              New temporary password
                            </label>
                            <input id={`pw-${u.id}`} name="password" className="input font-mono" defaultValue={tempPassword()} minLength={10} required />
                            <PendingSubmit className="btn btn-primary w-full" pendingText="Resetting…">
                              Reset & sign out
                            </PendingSubmit>
                          </ActionForm>
                        </details>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        </div>

        <div className="space-y-4">
          <Panel title="Add staff member">
            <ActionForm action={createStaffAction} className="space-y-3">
              <div>
                <label className="label" htmlFor="name">
                  Full name
                </label>
                <input id="name" name="name" required maxLength={120} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="email">
                  Email
                </label>
                <input id="email" name="email" type="email" required maxLength={200} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="role">
                  Role
                </label>
                <select id="role" name="role" defaultValue="sales" className="input">
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="password">
                  Temporary password
                </label>
                <input id="password" name="password" required minLength={10} className="input font-mono" defaultValue={tempPassword()} />
                <p className="mt-1 text-xs text-slate-500">At least 10 characters with letters and numbers. Share it securely.</p>
              </div>
              <PendingSubmit pendingText="Creating…">Create account</PendingSubmit>
            </ActionForm>
          </Panel>
          <Panel title="Roles">
            <ul className="space-y-2 text-sm">
              {roles.map((r) => (
                <li key={r}>
                  <span className="font-semibold text-navy-900">{ROLE_LABEL[r]}</span>{" "}
                  <span className="text-slate-500">
                    — {ROLE_HELP[r]} ({ROLE_PERMISSIONS[r].length} permissions)
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
