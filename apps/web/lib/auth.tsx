'use client';

// Auth state for the whole web app: who is logged in, login, logout, and the home page per role.
// This is for user experience only; the API checks the token and role on every request.
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch, AUTH_EXPIRED_EVENT } from './api';
import { clearToken, getToken, setToken } from './token';

/** The two roles, matching the API's Role enum. */
export type Role = 'COORDINATOR' | 'STAFF';

/** The logged-in user as returned by POST /auth/login and GET /auth/me. */
export type User = {
  id: number;
  email: string;
  role: Role;
  staffId: number | null;
  name: string;
};

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

type AuthContextValue = {
  user: User | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<User>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** The first page for each role after login. */
export function homeFor(role: Role): string {
  return role === 'COORDINATOR' ? '/coordinator' : '/staff';
}

/** Loads the current user from a stored token on start and shares auth state with every page. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const signOut = useCallback(() => {
    clearToken();
    setUser(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    if (!getToken()) {
      setStatus('anonymous');
      return;
    }
    apiFetch<{ user: User }>('/auth/me')
      .then(({ user: current }) => {
        setUser(current);
        setStatus('authenticated');
      })
      // A stored token that /me rejects is stale or expired, so start logged out.
      .catch(signOut);
  }, [signOut]);

  useEffect(() => {
    const onExpired = () => {
      signOut();
      router.replace('/login');
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [router, signOut]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await apiFetch<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(result.token);
    setUser(result.user);
    setStatus('authenticated');
    return result.user;
  }, []);

  const logout = useCallback(() => {
    signOut();
    router.replace('/login');
  }, [router, signOut]);

  const value = useMemo(() => ({ user, status, login, logout }), [user, status, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Reads auth state. Must be used inside AuthProvider. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
