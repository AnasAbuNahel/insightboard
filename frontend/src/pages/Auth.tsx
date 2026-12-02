import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { Logo } from "../components/Shell";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";

const DEMO = Array.from({ length: 24 }, (_, i) => ({ v: 40 + i * 3 + Math.sin(i / 2) * 10 }));

export default function Auth({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "", full_name: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === "login";
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await (isLogin ? login(form) : register(form)); navigate("/", { replace: true }); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Something went wrong"); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-16">
        <Logo />
        <h1 className="mt-10 text-3xl font-extrabold tracking-tight">{isLogin ? "Welcome back" : "Start analysing in minutes"}</h1>
        <p className="mt-2 text-slate-500">{isLogin ? "Sign in to your dashboard." : "Create an account, then import a CSV or load sample data."}</p>
        <form onSubmit={submit} className="mt-8 max-w-sm space-y-4">
          {!isLogin && <input className="field" placeholder="Full name" aria-label="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />}
          <input className="field" type="email" required placeholder="Email" aria-label="Email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="field" type="password" required minLength={8} placeholder="Password" aria-label="Password" autoComplete={isLogin ? "current-password" : "new-password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? "Please wait…" : isLogin ? "Sign in" : "Create account"}</button>
          {isLogin && <button type="button" className="w-full text-xs text-slate-500 hover:text-slate-900" onClick={() => setForm({ ...form, email: "demo@insightboard.dev", password: "Demo12345!" })}>Use demo account</button>}
        </form>
        <p className="mt-6 text-sm text-slate-500">{isLogin ? "No account? " : "Have an account? "}<Link to={isLogin ? "/register" : "/login"} className="font-semibold text-emerald-700">{isLogin ? "Create one" : "Sign in"}</Link></p>
      </div>
      <div className="relative hidden overflow-hidden bg-slate-950 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(40rem_30rem_at_70%_20%,rgba(16,185,129,.25),transparent),radial-gradient(30rem_20rem_at_20%_90%,rgba(99,102,241,.25),transparent)]" />
        <div className="relative flex h-full flex-col justify-center gap-8 p-16 text-white">
          <h2 className="max-w-md text-4xl font-extrabold leading-tight">Know what sells, who buys, and what to do next.</h2>
          <div className="max-w-md rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
            <p className="text-sm text-slate-400">Revenue · last 90 days</p>
            <p className="mt-1 text-3xl font-extrabold">$184,920 <span className="text-sm font-semibold text-emerald-400">+18.4%</span></p>
            <div className="mt-3 h-24"><ResponsiveContainer width="100%" height="100%"><AreaChart data={DEMO}><Area dataKey="v" stroke="#34d399" strokeWidth={2} fill="#34d39922" /></AreaChart></ResponsiveContainer></div>
          </div>
          <p className="text-sm text-slate-400">CSV import · KPIs with period comparison · RFM customer segments · CSV export</p>
        </div>
      </div>
    </div>
  );
}
