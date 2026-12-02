import Link from "next/link";
import { Download } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/server/common";
import { formatDate } from "@/lib/format";
import { formatMoney, todayISO } from "@/lib/pricing";
import { BOOKING_STATUSES } from "@/lib/booking-status";
import { EmptyState, PageHeader, Panel, StatCard, Table } from "@/components/admin/ui";
import { BookingStatusBadge } from "@/components/admin/status-badges";
import { RevenueChart } from "@/components/admin/ops/charts";
import { KIND_LABEL } from "@/components/admin/ops/booking-table";
import { moneyByCurrency } from "@/components/admin/ops/queries";
import { getReports, parseReportRange } from "@/components/admin/ops/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reports" };

function ExportLink({ report, qs }: { report: string; qs: string }) {
  return (
    <a href={`/admin/reports/export?report=${report}&${qs}`} className="inline-flex items-center gap-1 text-sm font-semibold text-ocean-600 hover:underline">
      <Download className="h-3.5 w-3.5" /> CSV
    </a>
  );
}

export default async function ReportsPage(props: PageProps<"/admin/reports">) {
  await requirePermission("reports:view");
  const range = parseReportRange(await props.searchParams);
  const [data, settings] = await Promise.all([getReports(range), getSettings()]);
  const currency = settings.currency || "USD";
  const qs = `from=${range.from}&to=${range.to}`;
  const today = todayISO();
  const presets = [
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
    { label: "Last year", from: `${Number(today.slice(0, 4)) - 1}-01-01`, to: `${Number(today.slice(0, 4)) - 1}-12-31` },
    { label: "This month", from: `${today.slice(0, 7)}-01`, to: today },
  ];

  // Month series for the main currency between from..to (max 36 months)
  const months: { label: string; amount: number }[] = [];
  const [fy, fm] = range.from.split("-").map(Number);
  for (let i = 0; i < 36; i++) {
    const d = new Date(Date.UTC(fy, fm - 1 + i, 1));
    const key = d.toISOString().slice(0, 7);
    if (key > range.to.slice(0, 7)) break;
    months.push({
      label: d.toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }),
      amount: data.byMonth.filter((r) => r.month === key && r.currency === currency).reduce((s, r) => s + r.amount, 0),
    });
  }
  const totalRevenue = moneyByCurrency(data.byMonth);
  const paymentsCount = data.byMonth.reduce((s, r) => s + r.payments, 0);

  return (
    <>
      <PageHeader
        eyebrow="Reports & analytics"
        title="Reports"
        description={`Completed payments and bookings from ${formatDate(range.from)} to ${formatDate(range.to)}.`}
      />
      <form method="get" className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label htmlFor="from" className="label">
            From
          </label>
          <input id="from" type="date" name="from" defaultValue={range.from} className="input" />
        </div>
        <div>
          <label htmlFor="to" className="label">
            To
          </label>
          <input id="to" type="date" name="to" defaultValue={range.to} className="input" />
        </div>
        <button className="btn btn-primary">Apply</button>
        <div className="flex flex-wrap gap-1">
          {presets.map((p) => (
            <Link key={p.label} href={`/admin/reports?from=${p.from}&to=${p.to}`} className="btn btn-ghost text-xs">
              {p.label}
            </Link>
          ))}
        </div>
      </form>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Revenue received" value={<span className="text-xl">{totalRevenue}</span>} tone="teal" hint={`${paymentsCount} completed payments`} />
        <StatCard label="Bookings created" value={data.conversion.total} tone="blue" />
        <StatCard label="Converted (paid/confirmed)" value={data.conversion.converted} tone="green" />
        <StatCard
          label="Inquiry → confirmed"
          value={`${(data.conversion.rate * 100).toFixed(1)}%`}
          tone="purple"
          hint={`${data.conversion.cancelled} cancelled or refunded`}
        />
      </div>

      <Panel className="mt-4" title="Revenue by month" description={`Completed payments in ${currency}`} actions={<ExportLink report="month" qs={qs} />}>
        <RevenueChart data={months} currency={currency} height={260} />
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Revenue by package" actions={<ExportLink report="package" qs={qs} />}>
          {data.byPackage.length === 0 ? (
            <EmptyState title="No payments in this period" />
          ) : (
            <div className="-m-5">
              <Table head={["Package", "Bookings", "Revenue"]}>
                {data.byPackage.slice(0, 15).map((r) => (
                  <tr key={r.packageName + r.currency}>
                    <td className="px-4 py-2.5">{r.packageName}</td>
                    <td className="px-4 py-2.5">{r.bookings}</td>
                    <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{formatMoney(r.amount, r.currency)}</td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
        </Panel>
        <div className="space-y-4">
          <Panel title="Revenue by kind" actions={<ExportLink report="kind" qs={qs} />}>
            {data.byKind.length === 0 ? (
              <p className="text-sm text-slate-500">No payments in this period.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.byKind.map((r) => (
                  <li key={r.kind + r.currency} className="flex justify-between">
                    <span>
                      {KIND_LABEL[r.kind as keyof typeof KIND_LABEL] ?? "Other / custom"} <span className="text-slate-400">· {r.bookings} bookings</span>
                    </span>
                    <b>{formatMoney(r.amount, r.currency)}</b>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Revenue by category" description="A package in several categories counts in each." actions={<ExportLink report="category" qs={qs} />}>
            {data.byCategory.length === 0 ? (
              <p className="text-sm text-slate-500">No categorised payments in this period.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.byCategory.map((r) => (
                  <li key={r.category + r.kind + r.currency} className="flex justify-between gap-3">
                    <span>
                      {r.category} <span className="text-slate-400">· {KIND_LABEL[r.kind]}</span>
                    </span>
                    <b className="whitespace-nowrap">{formatMoney(r.amount, r.currency)}</b>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Bookings by status" description="Bookings created in the period" actions={<ExportLink report="status" qs={qs} />}>
          <ul className="space-y-2 text-sm">
            {BOOKING_STATUSES.map((s) => {
              const n = data.byStatus.find((r) => r.status === s)?.n ?? 0;
              const pct = data.conversion.total ? (n / data.conversion.total) * 100 : 0;
              return (
                <li key={s} className="grid grid-cols-[190px_1fr_40px] items-center gap-3">
                  <span>
                    <BookingStatusBadge status={s} />
                  </span>
                  <span className="h-2 rounded-full bg-slate-100">
                    <span className="block h-2 rounded-full bg-navy-600" style={{ width: `${pct}%` }} />
                  </span>
                  <b className="text-right">{n}</b>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Bookings by source & conversion" actions={<ExportLink report="source" qs={qs} />}>
          <div className="-m-5">
            <Table head={["Source", "Bookings", "Converted", "Conversion"]}>
              {data.bySource.map((r) => (
                <tr key={r.source}>
                  <td className="px-4 py-2.5">{r.source === "website" ? "Website" : "Staff (admin)"}</td>
                  <td className="px-4 py-2.5">{r.n}</td>
                  <td className="px-4 py-2.5">{r.converted}</td>
                  <td className="px-4 py-2.5 font-semibold">{r.n ? ((r.converted / r.n) * 100).toFixed(1) : "0.0"}%</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className="px-4 py-2.5">All</td>
                <td className="px-4 py-2.5">{data.conversion.total}</td>
                <td className="px-4 py-2.5">{data.conversion.converted}</td>
                <td className="px-4 py-2.5">{(data.conversion.rate * 100).toFixed(1)}%</td>
              </tr>
            </Table>
          </div>
          <p className="mt-6 text-xs text-slate-500">Converted = reached Payment Received, Confirmed, In Progress or Completed.</p>
        </Panel>
      </div>
    </>
  );
}
