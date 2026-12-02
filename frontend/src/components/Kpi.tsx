import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from "lucide-react";

export function KpiCard({ label, value, delta, icon: Icon, invert = false }: { label: string; value: string; delta: number | null; icon: LucideIcon; invert?: boolean }) {
  const good = delta !== null && (invert ? delta < 0 : delta > 0);
  const bad = delta !== null && (invert ? delta > 0 : delta < 0);
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-600"><Icon className="size-4" /></span>
      </div>
      <p className="mt-3 text-3xl font-extrabold tracking-tight">{value}</p>
      <p className={`mt-2 flex items-center gap-1 text-xs font-semibold ${good ? "text-emerald-600" : bad ? "text-rose-600" : "text-slate-400"}`}>
        {delta === null ? <Minus className="size-3.5" /> : delta >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
        {delta === null ? "No prior data" : `${delta > 0 ? "+" : ""}${delta}% vs previous period`}
      </p>
    </div>
  );
}
