const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export const money = (v: string | number, cents = false) => (cents ? usd2 : usd).format(Number(v));
export const compact = (v: string | number) => compactFmt.format(Number(v));
export const num = (v: number) => v.toLocaleString("en-US");

export function shortDate(iso: string, granularity: "day" | "week" | "month" = "day"): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return granularity === "month"
    ? d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function isoDaysAgo(end: string, days: number): string {
  const d = new Date(`${end}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days + 1);
  return d.toISOString().slice(0, 10);
}

/** Share of total, rounded, for legends. */
export function shares<T extends { revenue: string }>(rows: T[]): (T & { share: number })[] {
  const total = rows.reduce((s, r) => s + Number(r.revenue), 0) || 1;
  return rows.map((r) => ({ ...r, share: Math.round((Number(r.revenue) / total) * 1000) / 10 }));
}
