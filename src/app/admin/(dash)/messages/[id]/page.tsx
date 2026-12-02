import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { db } from "@/db";
import { contactMessages, customers } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatDateTime, whatsappLink } from "@/lib/format";
import { getSettings } from "@/lib/server/common";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/ops/action-form";
import { setMessageHandledAction } from "@/lib/actions/ops";

export const dynamic = "force-dynamic";
export const metadata = { title: "Message" };

export default async function MessageDetailPage(props: PageProps<"/admin/messages/[id]">) {
  const user = await requirePermission("messages:view");
  const id = Number((await props.params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [m] = await db.select().from(contactMessages).where(eq(contactMessages.id, id)).limit(1);
  if (!m) notFound();
  const [settings, [customer]] = await Promise.all([
    getSettings(),
    db
      .select({ id: customers.id, name: customers.name })
      .from(customers)
      .where(sql`lower(${customers.email}) = ${m.email.toLowerCase()}`)
      .limit(1),
  ]);
  const subject = `Re: ${m.subject || "Your message to " + settings.companyName}`;
  const body = `Hello ${m.name},\n\nThank you for contacting ${settings.companyName}.\n\n\n\n---\nOn ${formatDateTime(m.createdAt)} you wrote:\n> ${m.message.replace(/\n/g, "\n> ")}`;
  const mailto = `mailto:${m.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const wa = whatsappLink(m.phone, `Hello ${m.name}, this is ${settings.companyName} replying to your message.`);

  return (
    <>
      <PageHeader
        eyebrow={`Message · ${formatDateTime(m.createdAt)}`}
        title={m.subject || "(no subject)"}
        description={`From ${m.name}`}
        actions={
          <>
            {m.handled ? <Badge tone="green">Handled</Badge> : <Badge tone="amber">Open</Badge>}
            <ActionButton
              action={setMessageHandledAction}
              fields={{ id: m.id, handled: m.handled ? "false" : "true" }}
              label={m.handled ? "Re-open" : "Mark as handled"}
              className={m.handled ? "btn btn-outline" : "btn btn-primary"}
            />
            <Link href="/admin/messages" className="btn btn-ghost">
              Back
            </Link>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Panel title="Message">
          <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{m.message}</p>
        </Panel>
        <Panel title="Reply">
          <ul className="space-y-2 text-sm">
            <li className="text-slate-600">
              <span className="font-semibold text-slate-800">{m.name}</span>
              {customer && can(user.role, "customers:view") && (
                <Link href={`/admin/customers/${customer.id}`} className="ml-2 text-xs text-ocean-600 hover:underline">
                  Customer record →
                </Link>
              )}
            </li>
            <li>
              <a href={mailto} className="btn btn-primary w-full">
                <Mail className="h-4 w-4" /> Reply by email
              </a>
            </li>
            {wa && (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer" className="btn w-full bg-whatsapp text-white hover:opacity-90">
                  <MessageCircle className="h-4 w-4" /> Reply on WhatsApp
                </a>
              </li>
            )}
            {m.phone && (
              <li>
                <a href={`tel:${m.phone.replace(/\s/g, "")}`} className="btn btn-outline w-full">
                  <Phone className="h-4 w-4" /> Call {m.phone}
                </a>
              </li>
            )}
            <li className="pt-2 text-xs break-all text-slate-500">{m.email}</li>
          </ul>
          <p className="mt-4 text-xs text-slate-500">Mark the message as handled after replying so the team knows it is done.</p>
        </Panel>
      </div>
    </>
  );
}
