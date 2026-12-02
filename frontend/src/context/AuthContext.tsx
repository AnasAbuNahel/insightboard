import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import type { User } from "../lib/types";

interface Credentials {
  email: string;
  password: string;
  full_name?: string;
}

interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (c: Credentials) => Promise<User>;
  register: (c: Credentials) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<User>("/auth/me/");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const onAuth = (user: User) => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    qc.setQueryData(["me"], user);
    return user;
  };

  const loginM = useMutation({
    mutationFn: (c: Credentials) => api<User>("/auth/login/", { method: "POST", body: c }),
    onSuccess: onAuth,
  });
  const registerM = useMutation({
    mutationFn: (c: Credentials) => api<User>("/auth/register/", { method: "POST", body: c }),
    onSuccess: onAuth,
  });

  const value: AuthValue = {
    user: me.data ?? null,
    loading: me.isLoading,
    login: loginM.mutateAsync,
    register: registerM.mutateAsync,
    logout: async () => {
      await api("/auth/logout/", { method: "POST" });
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      qc.setQueryData(["me"], null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
