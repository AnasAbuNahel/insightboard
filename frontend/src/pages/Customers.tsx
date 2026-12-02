import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { money, num, shortDate } from "../lib/format";
import type { Customer, Segment } from "../lib/types";

const SEG_STYLE: Record<Segment, string> = {
  vip: "bg-amber-100 text-amber-800",
  loyal: "bg-emerald-100 text-emerald-800",
  new: "bg-sky-100 text-sky-800",
  at_risk: "bg-rose-100 text-rose-700",
  regular: "bg-slate-100 text-slate-600",
};
const SEG_LABEL: Record<Segment, string> = { vip: "VIP", loyal: "Loyal", new: "New", at_risk: "At risk", regular: "Regular" };

export default function Customers() {
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<Segment | "">("");
  const [ordering, setOrdering] = useState("-lifetime_value");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const segments = useQuery({ queryKey: ["segments"], queryFn: () => api<{ key: Segment; label: string; description: string; count: number }[]>("/customers/segments/") });
  const params = new URLSearchParams({ search, ordering, page: String(page), ...(segment ? { segment } : {}) });
  const list = useQuery({ queryKey: ["customers", params.toString()], queryFn: () => api<{ count: number; results: Customer[] }>(`/customers/?${params}`), placeholderData: keepPreviousData });
  const detail = useQuery({ queryKey: ["customer", open], queryFn: () => api<{ customer: Customer; orders: { external_id: string; date: string; channel: string; product: string; quantity: number; revenue: string }[] }>(`/customers/${open}/`), enabled: open !== null });
  const pages = Math.max(1, Math.ceil((list.data?.count ?? 0) / 25));
  const sortBtn = (field: string, label: string) => (
    <button type="button" className="font-medium hover:text-slate-900" onClick={() => { setOrdering(ordering === `-${field}` ? field : `-${field}`); setPage(1); }}>
      {label}{ordering.endsWith(field) ? (ordering.startsWith("-") ? " ↓" : " ↑") : ""}
    </button>
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Customers</h1>
        <p className="text-sm text-slate-500">Automatic segmentation by recency, frequency and spend (RFM).</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {segments.data?.map((s) => (
          <button key={s.key} type="button" onClick={() => { setSegment(segment === s.key ? "" : s.key); setPage(1); }} title={s.description}
            className={`card p-4 text-left transition hover:shadow-md ${segment === s.key ? "ring-2 ring-emerald-500" : ""}`}>
            <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${SEG_STYLE[s.key]}`}>{SEG_LABEL[s.key]}</span>
            <p className="mt-3 text-2xl font-extrabold">{num(s.count)}</p>
            <p className="line-clamp-1 text-xs text-slate-500">{s.description}</p>
          </button>
        ))}
      </div>
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input className="field pl-9" placeholder="Search by name or email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search customers" />
          </div>
          <span className="text-sm text-slate-500">{num(list.data?.count ?? 0)} customers</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr><th className="px-4 py-3">{sortBtn("name", "Customer")}</th><th className="px-4 py-3">Segment</th><th className="px-4 py-3 text-right">{sortBtn("orders_count", "Orders")}</th><th className="px-4 py-3 text-right">{sortBtn("lifetime_value", "Lifetime value")}</th><th className="px-4 py-3 text-right">{sortBtn("last_order", "Last order")}</th></tr>
            </thead>
            <tbody className={list.isFetching ? "opacity-60" : ""}>
              {list.data?.results.map((c) => (
                <tr key={c.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => setOpen(c.id)}>
                  <td className="px-4 py-3"><p className="font-semibold">{c.name}</p><p className="text-xs text-slate-500">{c.email} · {c.country}</p></td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${SEG_STYLE[c.segment]}`}>{SEG_LABEL[c.segment]}</span></td>
                  <td className="px-4 py-3 text-right">{c.orders_count}</td>
                  <td className="px-4 py-3 text-right font-semibold">{c.lifetime_value ? money(c.lifetime_value) : "–"}</td>
                  <td className="px-4 py-3 text-right text-slate-500">{c.last_order ? shortDate(c.last_order) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 p-3">
          <button type="button" className="btn-soft px-2.5" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="size-4" /></button>
          <span className="text-sm text-slate-500">Page {page} of {pages}</span>
          <button type="button" className="btn-soft px-2.5" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      {open !== null && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(null)}>
          <aside role="dialog" aria-modal="true" className="h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
            <button type="button" className="float-right rounded-lg p-1 hover:bg-slate-100" onClick={() => setOpen(null)} aria-label="Close"><X className="size-5" /></button>
            {detail.data && (
              <>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${SEG_STYLE[detail.data.customer.segment]}`}>{SEG_LABEL[detail.data.customer.segment]}</span>
                <h2 className="mt-3 text-xl font-extrabold">{detail.data.customer.name}</h2>
                <p className="text-sm text-slate-500">{detail.data.customer.email} · {detail.data.customer.country}</p>
                <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Orders</p><p className="text-lg font-bold">{detail.data.customer.orders_count}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Lifetime</p><p className="text-lg font-bold">{money(detail.data.customer.lifetime_value ?? 0)}</p></div>
                  <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Since</p><p className="text-lg font-bold">{detail.data.customer.first_order ? shortDate(detail.data.customer.first_order, "month") : "–"}</p></div>
                </div>
                <h3 className="mt-6 text-sm font-bold">Recent orders</h3>
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                  {detail.data.orders.map((o) => (
                    <li key={o.external_id} className="flex items-center justify-between py-2.5">
                      <div><p className="font-medium">{o.product} × {o.quantity}</p><p className="text-xs capitalize text-slate-500">{shortDate(o.date)} · {o.channel}</p></div>
                      <span className="font-semibold">{money(o.revenue, true)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
