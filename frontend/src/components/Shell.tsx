import { BarChart3, LogOut, Upload, Users } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`flex items-center gap-2.5 text-lg font-extrabold tracking-tight ${dark ? "text-white" : ""}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden><rect width="32" height="32" rx="8" fill={dark ? "#0f172a" : "#020617"} /><path d="M7 22l6-7 5 4 7-9" fill="none" stroke="#34d399" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="25" cy="10" r="2.2" fill="#34d399" /></svg>
      InsightBoard
    </span>
  );
}

const NAV = [
  { to: "/", label: "Dashboard", icon: BarChart3, end: true },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/import", label: "Import data", icon: Upload },
];

export function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-slate-950 p-4 text-slate-300 lg:flex">
        <div className="px-2 py-1"><Logo dark /></div>
        <nav className="mt-8 space-y-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white"}`}>
              <Icon className="size-4" /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto rounded-xl bg-white/5 p-3">
          <p className="truncate text-xs text-slate-400">{user?.email}</p>
          <button type="button" className="mt-2 flex items-center gap-2 text-sm text-slate-300 hover:text-white" onClick={async () => { await logout(); navigate("/login"); }}>
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <Logo />
          <nav className="flex gap-1">
            {NAV.map(({ to, icon: Icon, label, end }) => (
              <NavLink key={to} to={to} end={end} aria-label={label} className={({ isActive }) => `rounded-lg p-2 ${isActive ? "bg-slate-900 text-white" : "text-slate-600"}`}><Icon className="size-4" /></NavLink>
            ))}
          </nav>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
