import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { apiLogin, apiMe } from "../lib/api";
import { clearTokens, saveTokens } from "../lib/storage";

export type AppUser = {
  id: string;
  email?: string | null;
  phone?: string | null;
  emailVerified?: boolean;
  phoneVerified?: boolean;
};

type AuthContextValue = {
  user: AppUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => {},
  logout: async () => {},
  refreshMe: async () => {},
});

function mapMe(me: any): AppUser {
  // /auth/me ahora devuelve: { id, email, phone, emailVerifiedAt, phoneVerifiedAt }
  return {
    id: me?.id || me?.userId,
    email: me?.email ?? null,
    phone: me?.phone ?? null,
    emailVerified: !!me?.emailVerifiedAt,
    phoneVerified: !!me?.phoneVerifiedAt,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  async function refreshMe() {
    try {
      const me = await apiMe();
      setUser(mapMe(me));
    } catch {
      setUser(null);
    }
  }

  useEffect(() => {
    (async () => {
      setLoading(true);
      await refreshMe().finally(() => setLoading(false));
    })();
  }, []);

  async function login(email: string, password: string) {
    const res = await apiLogin(email, password);
    const access = res?.accessToken || res?.token;
    const refresh = res?.refreshToken;
    if (access) await saveTokens(access, refresh);
    await refreshMe();
  }

  async function logout() {
    try {
      await clearTokens();
    } finally {
      setUser(null);
    }
  }

  const value = useMemo(() => ({ user, loading, login, logout, refreshMe }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export function needsVerification(u: AppUser | null) {
  if (!u) return false;
  const needsEmail = !!u.email && !u.emailVerified;
  const needsPhone = !!u.phone && !u.phoneVerified;
  return needsEmail || needsPhone;
}

export function firstPendingChannel(u: AppUser | null): { type: "EMAIL" | "PHONE"; destination: string } | null {
  if (!u) return null;
  if (u.email && !u.emailVerified) return { type: "EMAIL", destination: u.email };
  if (u.phone && !u.phoneVerified) return { type: "PHONE", destination: u.phone };
  return null;
}
