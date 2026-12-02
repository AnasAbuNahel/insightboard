/**
 * Small fetch wrapper.
 * - Auth lives in httpOnly cookies (never in JS / localStorage).
 * - Unsafe requests echo the CSRF cookie in the X-CSRFToken header.
 * - A 401 triggers one silent token refresh, shared by concurrent requests.
 */
const BASE = import.meta.env.VITE_API_URL ?? "/api";
export const apiBase = BASE;

export class ApiError extends Error {
  constructor(
    public status: number,
    public data: unknown,
  ) {
    super(extractMessage(data) ?? `Request failed (${status})`);
  }
}

export function extractMessage(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return extractMessage(data[0]);
  if (typeof data === "object") {
    const obj = data as Record<string, unknown>;
    if ("detail" in obj) return extractMessage(obj.detail);
    const first = Object.values(obj)[0];
    return extractMessage(first);
  }
  return null;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureCsrf(): Promise<string> {
  let token = getCookie("csrftoken");
  if (!token) {
    await fetch(`${BASE}/auth/csrf/`, { credentials: "include" });
    token = getCookie("csrftoken");
  }
  return token ?? "";
}

let refreshing: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh/`, {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRFToken": await ensureCsrf() },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export async function api<T>(
  path: string,
  options: { method?: Method; body?: unknown; retried?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["X-CSRFToken"] = await ensureCsrf();

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: "include",
    signal: options.signal,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 401 && !options.retried && !path.startsWith("/auth/")) {
    if (await refreshSession()) return api<T>(path, { ...options, retried: true });
  }
  if (res.status === 204) return undefined as T;
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}
