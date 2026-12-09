import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { auth as authApi } from './api/endpoints';
import { getToken, setOrgScope, setToken, SESSION_EXPIRED_EVENT } from './api/client';
import type { AuthUser } from './types';

interface AuthCtx {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  signup: (organizationName: string, username: string, password: string) => Promise<void>;
  acceptInvite: (inviteToken: string, username: string, password: string) => Promise<void>;
  ssoFromShop: (shopToken: string) => Promise<void>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

function decodeUser(token: string): AuthUser | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return {
      id: payload.sub,
      username: payload.username,
      role: payload.role,
      organizationId: payload.orgId ?? null,
    };
  } catch {
    return null;
  }
}

function isExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = getToken();
    if (t) {
      // A saved login older than its expiry (12h by default) is rejected by
      // the backend with "invalid token". Drop it here so the user lands on
      // the login page instead of a page full of errors.
      if (isExpired(t)) {
        setToken(null);
        setOrgScope(null);
      } else {
        setUser(decodeUser(t));
      }
    }
    setLoading(false);

    // Any API call that comes back 401 (expired / bad token) signs us out.
    const onExpired = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  const login = async (username: string, password: string) => {
    const res = await authApi.login(username, password);
    setToken(res.token);
    setOrgScope(null);
    setUser(res.user);
  };

  const signup = async (organizationName: string, username: string, password: string) => {
    const res = await authApi.signup(organizationName, username, password);
    setToken(res.token);
    setOrgScope(null);
    setUser(res.user);
  };

  const acceptInvite = async (inviteToken: string, username: string, password: string) => {
    const res = await authApi.acceptInvite(inviteToken, username, password);
    setToken(res.token);
    setOrgScope(null);
    setUser(res.user);
  };

  const ssoFromShop = async (shopToken: string) => {
    const res = await authApi.ssoFromShop(shopToken);
    setToken(res.token);
    setOrgScope(null);
    setUser(res.user);
  };

  const logout = () => {
    setToken(null);
    setOrgScope(null);
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, signup, acceptInvite, ssoFromShop, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
