"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const fmt = (currency: string) => (v: number) =>
  `${currency} ${Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function RevenueChart({
  data,
  currency = "USD",
  height = 240,
}: {
  data: { label: string; amount: number }[];
  currency?: string;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0e7c86" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#0e7c86" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#eef2f5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#71808d" }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fontSize: 11, fill: "#71808d" }}
            axisLine={false}
            tickLine={false}
            width={64}
            tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(v))}
          />
          <Tooltip formatter={(v) => [fmt(currency)(Number(v)), "Revenue"]} />
          <Area type="monotone" dataKey="amount" stroke="#0e7c86" strokeWidth={2.5} fill="url(#rev)" dot={{ r: 3 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusDoughnut({ data }: { data: { name: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const shown = total > 0 ? data.filter((d) => d.value > 0) : [{ name: "None", value: 1, color: "#e2e8f0" }];
  return (
    <div>
      <div className="relative mx-auto h-44 max-w-[230px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={shown} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="95%" paddingAngle={total ? 2 : 0} stroke="none">
              {shown.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
            {total > 0 && <Tooltip />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <strong className="text-2xl text-navy-900">{total}</strong>
          <small className="text-xs text-slate-500">Total</small>
        </div>
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
            {d.name}
            <b className="ml-auto text-navy-900">{d.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
