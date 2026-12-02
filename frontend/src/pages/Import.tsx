import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Trash2, UploadCloud } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { api, apiBase, ApiError } from "../lib/api";
import { num } from "../lib/format";
import type { ImportResult } from "../lib/types";

async function uploadCsv(file: File): Promise<ImportResult> {
  // multipart upload: let the browser set the boundary, reuse CSRF handling from api()
  const form = new FormData();
  form.append("file", file);
  const token = document.cookie.match(/(?:^|; )csrftoken=([^;]*)/)?.[1] ?? "";
  const res = await fetch(`${apiBase}/imports/`, { method: "POST", body: form, credentials: "include", headers: { "X-CSRFToken": decodeURIComponent(token) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export default function Import() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const history = useQuery({ queryKey: ["imports"], queryFn: () => api<{ id: number; filename: string; rows_total: number; rows_imported: number; rows_skipped: number; error_count: number; created_at: string }[]>("/imports/") });
  const up = useMutation({
    mutationFn: async (file: File) => { await api("/auth/csrf/"); return uploadCsv(file); },
    onSuccess: () => qc.invalidateQueries(),
  });
  const reset = useMutation({ mutationFn: () => api("/demo-data/", { method: "DELETE" }), onSuccess: () => qc.invalidateQueries() });
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) up.mutate(f); };
  const r = up.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Import sales data</h1>
        <p className="text-sm text-slate-500">Upload a CSV from Shopify, WooCommerce, your POS or a spreadsheet. Every row is validated; re-uploading the same file never creates duplicates.</p>
      </div>
      <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
        className={`card flex w-full flex-col items-center gap-3 border-2 border-dashed p-12 text-center transition ${drag ? "border-emerald-500 bg-emerald-50" : "hover:border-slate-300"}`}>
        <UploadCloud className={`size-10 ${up.isPending ? "animate-bounce text-emerald-500" : "text-slate-400"}`} />
        <p className="font-semibold">{up.isPending ? "Validating and importing…" : "Drop your CSV here or click to browse"}</p>
        <p className="text-xs text-slate-500">Up to 5 MB · columns: order_id, date, customer_name, customer_email, country, channel, product, category, quantity, unit_price</p>
      </button>
      <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) up.mutate(f); e.target.value = ""; }} />
      <div className="flex flex-wrap gap-3">
        <a className="btn-soft" href={`${apiBase}/imports/template.csv`}><FileSpreadsheet className="size-4" /> Download template</a>
        <button type="button" className="btn-soft text-rose-600" onClick={() => confirm("Delete all your data?") && reset.mutate()}><Trash2 className="size-4" /> Delete all data</button>
      </div>

      {up.error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{up.error instanceof ApiError ? up.error.message : "Upload failed"}</p>}
      {r && (
        <div className="card p-5">
          <div className="flex items-center gap-3"><CheckCircle2 className="size-6 text-emerald-500" /><h2 className="font-bold">Import finished</h2></div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50 p-3"><p className="text-2xl font-extrabold text-emerald-700">{num(r.rows_imported)}</p><p className="text-xs text-emerald-800">imported</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-2xl font-extrabold">{num(r.rows_skipped)}</p><p className="text-xs text-slate-500">duplicates skipped</p></div>
            <div className="rounded-xl bg-rose-50 p-3"><p className="text-2xl font-extrabold text-rose-700">{num(r.errors.length)}</p><p className="text-xs text-rose-700">rows with errors</p></div>
          </div>
          {r.errors.length > 0 && (
            <div className="mt-5 max-h-72 overflow-y-auto rounded-xl border border-rose-100">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-rose-50 text-left text-xs text-rose-800"><tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Column</th><th className="px-3 py-2">Problem</th></tr></thead>
                <tbody>{r.errors.map((e, i) => <tr key={i} className="border-t border-rose-50"><td className="px-3 py-2 font-mono">{e.row}</td><td className="px-3 py-2 font-mono">{e.field}</td><td className="px-3 py-2"><AlertTriangle className="mr-1 inline size-3.5 text-rose-500" />{e.message}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="card p-5">
        <h2 className="font-bold">Import history</h2>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {history.data?.length ? history.data.map((j) => (
            <li key={j.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <FileSpreadsheet className="size-4 text-slate-400" /><span className="font-medium">{j.filename}</span>
              <span className="ml-auto text-slate-500">{num(j.rows_imported)} imported · {num(j.rows_skipped)} skipped · {j.error_count} errors</span>
            </li>
          )) : <li className="py-2 text-slate-500">No imports yet.</li>}
        </ul>
      </div>
    </div>
  );
}
