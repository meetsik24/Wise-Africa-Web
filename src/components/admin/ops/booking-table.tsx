import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Table } from "@/components/admin/ui";
import { BookingStatusBadge } from "@/components/admin/status-badges";
import { formatDate } from "@/lib/format";
import { formatMoney, toNumber } from "@/lib/pricing";
import type { BookingStatus } from "@/db/schema";

export interface BookingRow {
  id: number;
  reference: string;
  status: BookingStatus;
  packageName: string;
  packageKind?: "safari" | "zanzibar_tour" | null;
  bookingType: "shared" | "private";
  travelDate: string | null;
  guests: number;
  estimatedTotal: string | null;
  confirmedTotal: string | null;
  amountPaid: string;
  currency: string;
  customerName?: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  assignedName?: string | null;
}

export const KIND_LABEL = { safari: "Safari", zanzibar_tour: "Zanzibar tour" } as const;

export function TotalCell({ b }: { b: Pick<BookingRow, "estimatedTotal" | "confirmedTotal" | "currency"> }) {
  if (b.confirmedTotal) return <span className="font-semibold text-navy-900">{formatMoney(b.confirmedTotal, b.currency)}</span>;
  if (b.estimatedTotal)
    return (
      <span className="text-slate-500" title="Estimate — final price not confirmed yet">
        ~{formatMoney(b.estimatedTotal, b.currency)}
      </span>
    );
  return <span className="text-slate-400">On request</span>;
}

export function PaymentCell({ b }: { b: Pick<BookingRow, "confirmedTotal" | "amountPaid" | "currency"> }) {
  const total = toNumber(b.confirmedTotal);
  const paid = toNumber(b.amountPaid) ?? 0;
  if (!total) return <span className="text-xs text-slate-400">{paid > 0 ? formatMoney(paid, b.currency) + " paid" : "—"}</span>;
  const pct = Math.min(100, Math.round((paid / total) * 100));
  return (
    <div className="min-w-24">
      <div className="h-1.5 w-full rounded-full bg-slate-100">
        <div className={`h-1.5 rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 text-xs text-slate-500">
        {formatMoney(paid, b.currency)} · {pct}%
      </div>
    </div>
  );
}

export function BookingTable({ rows, showCustomer = true, showAssigned = false }: { rows: BookingRow[]; showCustomer?: boolean; showAssigned?: boolean }) {
  const head = [
    "Booking",
    ...(showCustomer ? ["Customer"] : []),
    "Tour / service",
    "Travel date",
    "Total",
    "Payment",
    "Status",
    ...(showAssigned ? ["Assigned"] : []),
    "",
  ];
  return (
    <Table head={head}>
      {rows.map((b) => (
        <tr key={b.id} className="hover:bg-slate-50">
          <td className="px-4 py-3 whitespace-nowrap">
            <Link href={`/admin/bookings/${b.id}`} className="font-semibold text-navy-700 hover:underline">
              {b.reference}
            </Link>
          </td>
          {showCustomer && (
            <td className="px-4 py-3">
              <div className="font-medium text-slate-800">{b.customerName}</div>
              <div className="text-xs text-slate-500">{b.customerEmail || b.customerPhone || ""}</div>
            </td>
          )}
          <td className="px-4 py-3">
            <div className="max-w-64 truncate text-slate-800" title={b.packageName}>
              {b.packageName}
            </div>
            <div className="text-xs text-slate-500">
              {b.packageKind ? KIND_LABEL[b.packageKind] + " · " : ""}
              {b.bookingType === "private" ? "Private" : "Shared"} · {b.guests} guest{b.guests === 1 ? "" : "s"}
            </div>
          </td>
          <td className="px-4 py-3 whitespace-nowrap">{formatDate(b.travelDate)}</td>
          <td className="px-4 py-3 whitespace-nowrap">
            <TotalCell b={b} />
          </td>
          <td className="px-4 py-3">
            <PaymentCell b={b} />
          </td>
          <td className="px-4 py-3">
            <BookingStatusBadge status={b.status} />
          </td>
          {showAssigned && <td className="px-4 py-3 text-xs text-slate-600">{b.assignedName ?? "—"}</td>}
          <td className="px-2 py-3 text-right">
            <Link href={`/admin/bookings/${b.id}`} aria-label={`Open ${b.reference}`} className="text-slate-400 hover:text-navy-700">
              <ChevronRight className="h-4 w-4" />
            </Link>
          </td>
        </tr>
      ))}
    </Table>
  );
}

/** Hex colors for status tones (charts / calendar). */
export const TONE_HEX = {
  gray: "#94a3b8",
  blue: "#3b82f6",
  amber: "#f59e0b",
  green: "#10b981",
  red: "#ef4444",
  teal: "#14b8a6",
  purple: "#8b5cf6",
} as const;
