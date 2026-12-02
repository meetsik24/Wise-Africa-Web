import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toCsv } from "@/lib/format";
import { audit } from "@/lib/server/common";
import { BOOKING_STATUS_LABEL } from "@/lib/booking-status";
import { getReports, parseReportRange } from "@/components/admin/ops/reports";

export const dynamic = "force-dynamic";

const REPORTS = ["month", "package", "kind", "category", "status", "source"] as const;
type ReportKey = (typeof REPORTS)[number];

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(user.role, "reports:view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const sp = Object.fromEntries(req.nextUrl.searchParams.entries());
  const report = (REPORTS as readonly string[]).includes(sp.report) ? (sp.report as ReportKey) : "month";
  const range = parseReportRange(sp);
  const d = await getReports(range);

  let rows: Record<string, unknown>[];
  switch (report) {
    case "month":
      rows = d.byMonth.map((r) => ({ month: r.month, currency: r.currency, revenue: r.amount, payments: r.payments }));
      break;
    case "package":
      rows = d.byPackage.map((r) => ({ package: r.packageName, currency: r.currency, revenue: r.amount, bookings: r.bookings }));
      break;
    case "kind":
      rows = d.byKind.map((r) => ({ kind: r.kind, currency: r.currency, revenue: r.amount, bookings: r.bookings }));
      break;
    case "category":
      rows = d.byCategory.map((r) => ({ category: r.category, kind: r.kind, currency: r.currency, revenue: r.amount, bookings: r.bookings }));
      break;
    case "status":
      rows = d.byStatus.map((r) => ({ status: BOOKING_STATUS_LABEL[r.status], bookings: r.n }));
      break;
    case "source":
      rows = d.bySource.map((r) => ({
        source: r.source,
        bookings: r.n,
        converted: r.converted,
        conversion_percent: r.n ? ((r.converted / r.n) * 100).toFixed(1) : "0.0",
      }));
      break;
  }
  const columns = rows[0] ? Object.keys(rows[0]) : ["no_data"];
  await audit(user.id, "report.export", "report", report, range);
  return new NextResponse("﻿" + toCsv(rows, columns), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wiseafrica-${report}-${range.from}_${range.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
