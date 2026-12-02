import Link from "next/link";
import { count, desc, ilike, or, sql } from "drizzle-orm";
import { Search } from "lucide-react";
import { db } from "@/db";
import { bookings, customers } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { EmptyState, PageHeader, Pagination, Table, param, parsePage } from "@/components/admin/ui";
import { likeTerm, moneyByCurrency } from "@/components/admin/ops/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customers" };

const PAGE_SIZE = 25;

export default async function CustomersPage(props: PageProps<"/admin/customers">) {
  await requirePermission("customers:view");
  const sp = await props.searchParams;
  const q = param(sp.q)?.slice(0, 100);
  const page = parsePage(sp.page);
  const where = q
    ? or(ilike(customers.name, likeTerm(q)), ilike(customers.email, likeTerm(q)), ilike(customers.phone, likeTerm(q)), ilike(customers.whatsapp, likeTerm(q)))
    : undefined;

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
        country: customers.country,
        createdAt: customers.createdAt,
        bookingCount: sql<number>`(select count(*)::int from ${bookings} where ${bookings.customerId} = ${customers.id})`,
        spend: sql<{ currency: string; amount: number }[]>`(
          select coalesce(json_agg(json_build_object('currency', t.currency, 'amount', t.amount)), '[]'::json)
          from (select ${bookings.currency} as currency, sum(${bookings.amountPaid})::float8 as amount
                from ${bookings} where ${bookings.customerId} = ${customers.id} group by ${bookings.currency}) t)`,
        lastTravel: sql<string | null>`(select max(${bookings.travelDate})::text from ${bookings} where ${bookings.customerId} = ${customers.id})`,
      })
      .from(customers)
      .where(where)
      .orderBy(desc(customers.createdAt), desc(customers.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(customers).where(where),
  ]);

  return (
    <>
      <PageHeader eyebrow="CRM" title="Customers" description="Everyone who has booked or enquired, with booking history and total spend." />
      <form method="get" className="card mb-4 flex flex-col gap-2 p-4 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="q" className="sr-only">
            Search customers
          </label>
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input id="q" name="q" defaultValue={q} placeholder="Name, email or phone…" className="input pl-9" />
        </div>
        <button className="btn btn-primary">Search</button>
        {q && (
          <Link href="/admin/customers" className="btn btn-ghost">
            Clear
          </Link>
        )}
      </form>
      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-5">
            <EmptyState title={q ? "No customers match your search" : "No customers yet"} />
          </div>
        ) : (
          <Table head={["Customer", "Contact", "Country", "Bookings", "Total paid", "Last travel date", "Since"]}>
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link href={`/admin/customers/${c.id}`} className="font-semibold text-navy-700 hover:underline">
                    {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div>{c.email ?? ""}</div>
                  <div>{c.phone ?? ""}</div>
                </td>
                <td className="px-4 py-3 text-slate-600">{c.country ?? "—"}</td>
                <td className="px-4 py-3 font-semibold text-navy-900">{c.bookingCount}</td>
                <td className="px-4 py-3 whitespace-nowrap">{moneyByCurrency(c.spend)}</td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">{formatDate(c.lastTravel)}</td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-500">{formatDate(c.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/customers" params={{ q }} />
      </div>
    </>
  );
}
