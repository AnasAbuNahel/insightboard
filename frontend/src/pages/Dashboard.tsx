import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DollarSign, Download, Package, Repeat, ShoppingCart, Sparkles, Upload, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiCard } from "../components/Kpi";
import { api, apiBase } from "../lib/api";
import { compact, isoDaysAgo, money, num, shares, shortDate } from "../lib/format";
import type { Filters, Overview } from "../lib/types";

const PALETTE = ["#10b981", "#6366f1", "#f59e0b", "#ec4899", "#0ea5e9", "#8b5cf6"];
const RANGES = [{ label: "30D", days: 30 }, { label: "90D", days: 90 }, { label: "6M", days: 182 }, { label: "12M", days: 365 }];

function EmptyState() {
  const qc = useQueryClient();
  const demo = useMutation({ mutationFn: () => api("/demo-data/", { method: "POST" }), onSuccess: () => qc.invalidateQueries() });
  return (
    <div className="mx-auto max-w-2xl p-6 py-20 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700"><Sparkles className="size-7" /></span>
      <h1 className="mt-6 text-3xl font-extrabold tracking-tight">Turn your sales data into answers</h1>
      <p className="mt-3 text-slate-500">Import a CSV export from your store, POS or marketplace, or explore the dashboard instantly with 18 months of realistic sample data.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" className="btn-accent" disabled={demo.isPending} onClick={() => demo.mutate()}><Sparkles className="size-4" /> {demo.isPending ? "Generating…" : "Load sample data"}</button>
        <Link to="/import" className="btn-soft"><Upload className="size-4" /> Import CSV</Link>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const filters = useQuery({ queryKey: ["filters"], queryFn: () => api<Filters>("/filters/") });
  const [days, setDays] = useState(90);
  const [channel, setChannel] = useState("");
  const [country, setCountry] = useState("");
  const [category, setCategory] = useState("");
  const base = useQuery({ queryKey: ["overview-bounds"], queryFn: () => api<Overview>("/overview/"), enabled: !!filters.data?.has_data });
  const end = base.data?.range.end;
  const params = new URLSearchParams({ ...(end ? { start: isoDaysAgo(end, days), end } : {}), channel, country, category });
  const ov = useQuery({ queryKey: ["overview", params.toString()], queryFn: () => api<Overview>(`/overview/?${params}`), enabled: !!end, placeholderData: (p) => p });

  if (filters.data && !filters.data.has_data) return <EmptyState />;
  const d = ov.data;
  const k = d?.kpis;
  const series = d?.series.map((s) => ({ ...s, revenue: Number(s.revenue), label: shortDate(s.date, d.range.granularity) })) ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-2xl font-extrabold tracking-tight">Sales overview</h1>
          <p className="text-sm text-slate-500">{d ? `${shortDate(d.range.start)} – ${shortDate(d.range.end)} · compared with the previous ${d.range.days} days` : "Loading…"}</p>
        </div>
        <div className="flex rounded-xl bg-slate-200/60 p-1" role="tablist" aria-label="Date range">
          {RANGES.map((r) => (
            <button key={r.label} type="button" role="tab" aria-selected={days === r.days} onClick={() => setDays(r.days)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${days === r.days ? "bg-white shadow-sm" : "text-slate-500"}`}>{r.label}</button>
          ))}
        </div>
        <select className="field w-auto" value={channel} onChange={(e) => setChannel(e.target.value)} aria-label="Channel"><option value="">All channels</option>{filters.data?.channels.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
        <select className="field w-auto" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Country"><option value="">All countries</option>{filters.data?.countries.map((c) => <option key={c}>{c}</option>)}</select>
        <select className="field w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category"><option value="">All categories</option>{filters.data?.categories.map((c) => <option key={c}>{c}</option>)}</select>
        <a className="btn-soft" href={`${apiBase}/export.csv?${params}`}><Download className="size-4" /> Export</a>
      </div>

      <div className={`grid grid-cols-2 gap-4 transition-opacity lg:grid-cols-3 xl:grid-cols-6 ${ov.isFetching ? "opacity-60" : ""}`}>
        <KpiCard label="Revenue" value={k ? money(k.revenue.value) : "–"} delta={k?.revenue.delta ?? null} icon={DollarSign} />
        <KpiCard label="Orders" value={k ? num(k.orders.value) : "–"} delta={k?.orders.delta ?? null} icon={ShoppingCart} />
        <KpiCard label="Avg. order value" value={k ? money(k.aov.value, true) : "–"} delta={k?.aov.delta ?? null} icon={Package} />
        <KpiCard label="Customers" value={k ? num(k.customers.value) : "–"} delta={k?.customers.delta ?? null} icon={Users} />
        <KpiCard label="Repeat rate" value={k ? `${k.repeat_rate.value}%` : "–"} delta={k?.repeat_rate.delta ?? null} icon={Repeat} />
        <KpiCard label="Units sold" value={k ? compact(k.units.value) : "–"} delta={k?.units.delta ?? null} icon={Package} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="card p-5">
          <h2 className="font-bold">Revenue trend <span className="text-sm font-normal text-slate-400">· by {d?.range.granularity ?? "day"}</span></h2>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
                <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#10b981" stopOpacity={0.3} /><stop offset="1" stopColor="#10b981" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} minTickGap={24} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(v) => `$${compact(v)}`} width={56} />
                <Tooltip formatter={(v: number) => [money(v, true), "Revenue"]} contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0" }} />
                <Area type="monotone" dataKey="revenue" stroke="#059669" strokeWidth={2.5} fill="url(#g)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold">Sales channels</h2>
          <div className="mx-auto mt-2 h-48 w-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={d?.by_channel.map((c) => ({ ...c, value: Number(c.revenue) })) ?? []} dataKey="value" nameKey="key" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none">
                  {d?.by_channel.map((c, i) => <Cell key={c.key} fill={PALETTE[i % PALETTE.length]} />)}
                </Pie>
                <Tooltip formatter={(v: number) => money(v)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {shares(d?.by_channel ?? []).map((c, i) => (
              <li key={c.key} className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                <span className="capitalize">{c.key}</span>
                <span className="ml-auto font-semibold">{money(c.revenue)}</span>
                <span className="w-12 text-right text-slate-400">{c.share}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-1">
          <h2 className="font-bold">Revenue by category</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d?.by_category.map((c) => ({ ...c, revenue: Number(c.revenue) })) ?? []} layout="vertical" margin={{ left: 8, right: 16 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="key" tickLine={false} axisLine={false} width={90} tick={{ fontSize: 12, fill: "#334155" }} />
                <Tooltip formatter={(v: number) => money(v)} cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="revenue" fill="#6366f1" radius={[0, 6, 6, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card p-5 lg:col-span-1">
          <h2 className="font-bold">Top products</h2>
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400"><th className="pb-2 font-medium">Product</th><th className="pb-2 text-right font-medium">Units</th><th className="pb-2 text-right font-medium">Revenue</th></tr></thead>
            <tbody>
              {d?.top_products.map((p) => (
                <tr key={p.product} className="border-t border-slate-100">
                  <td className="py-2"><p className="font-medium">{p.product}</p><p className="text-xs text-slate-400">{p.category}</p></td>
                  <td className="py-2 text-right text-slate-600">{num(p.units)}</td>
                  <td className="py-2 text-right font-semibold">{money(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card p-5 lg:col-span-1">
          <h2 className="font-bold">Top markets</h2>
          <ul className="mt-4 space-y-3">
            {shares(d?.by_country ?? []).map((c) => (
              <li key={c.key}>
                <div className="flex justify-between text-sm"><span className="font-medium">{c.key}</span><span className="text-slate-500">{money(c.revenue)} · {c.share}%</span></div>
                <div className="mt-1.5 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${c.share}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
