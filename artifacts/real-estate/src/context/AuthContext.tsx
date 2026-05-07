import { useState, useEffect, ReactNode } from "react";
import { api, setCsrfToken, clearCsrfToken } from "@/lib/api";
import { AuthContext } from "./authContext";
import type { User } from "./authContext";

function applySession(data: User & { csrfToken?: string }): User {
  if (data.csrfToken) setCsrfToken(data.csrfToken);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { csrfToken: _, ...user } = data;
  return user as User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On mount: restore session from /auth/me (which always returns the csrfToken).
  useEffect(() => {
    api.me()
      .then((data) => setUser(applySession(data as User & { csrfToken?: string })))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    // POST /auth/login now returns csrfToken directly in the response body,
    // so we can set it immediately without a second round-trip to /auth/me.
    // This closes the race window where a mutation could fire before the token
    // was available, causing spurious 403 CSRF errors in cluster mode.
    const loginData = await api.login(email, password);
    const u = applySession(loginData as User & { csrfToken?: string });
    setUser(u);
    return u;
  };

  const register = async (
    email: string,
    password: string,
    name: string,
    role: "owner" | "agent",
    phone: string,
  ) => {
    const data = await api.register(email, password, name, role, phone);
    if ((data as { pending?: boolean }).pending) {
      throw Object.assign(
        new Error((data as { message?: string }).message),
        { pending: true },
      );
    }
    setUser(data as User);
  };

  const logout = async () => {
    await api.logout();
    clearCsrfToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
