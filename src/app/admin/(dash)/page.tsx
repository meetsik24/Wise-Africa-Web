import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/admin/ui";

// Placeholder — replaced by the admin operations builder.
export default async function DashboardPage() {
  const user = await requirePermission("dashboard:view");
  return <PageHeader eyebrow="Business overview" title="Dashboard" description={`Welcome back, ${user.name}.`} />;
}
