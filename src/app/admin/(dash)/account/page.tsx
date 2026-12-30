import { requireUser } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/permissions";
import { changeOwnPasswordAction } from "@/lib/actions/auth";
import { PageHeader, Panel } from "@/components/admin/ui";
import { ActionForm } from "@/components/admin/ops/action-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "My account" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader eyebrow="Account" title="My account" description={`${user.name} · ${user.email} · ${ROLE_LABEL[user.role]}`} />
      <Panel title="Change password" description="This signs you out on your other devices." className="max-w-lg">
        <ActionForm action={changeOwnPasswordAction} submitLabel="Change password" pendingText="Changing…">
          <input type="text" name="username" value={user.email} autoComplete="username" readOnly hidden />
          <div>
            <label className="label" htmlFor="current">Current password</label>
            <input id="current" name="current" type="password" autoComplete="current-password" required maxLength={200} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="password">New password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={200} className="input" />
            <p className="mt-1 text-xs text-slate-500">At least 10 characters, with letters and numbers.</p>
          </div>
          <div>
            <label className="label" htmlFor="repeat">New password again</label>
            <input id="repeat" name="repeat" type="password" autoComplete="new-password" required maxLength={200} className="input" />
          </div>
        </ActionForm>
      </Panel>
    </>
  );
}
