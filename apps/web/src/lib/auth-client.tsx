'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ApiResponse,
  AuthenticatedUserSummary,
  AuthTokenResponse,
} from '@buildmate/shared-types';
import { ApiClientError, apiRequest, getApiBaseUrl } from './api-client';

interface AuthContextValue {
  user: AuthenticatedUserSummary | null;
  accessToken: string | null;
  isLoading: boolean;
  setSession: (payload: AuthTokenResponse) => void;
  clearSession: () => void;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
  authFetch: <T>(path: string, init?: RequestInit) => Promise<ApiResponse<T>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUserSummary | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const setSession = useCallback((payload: AuthTokenResponse) => {
    setAccessToken(payload.accessToken);
    setUser(payload.user);
  }, []);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        clearSession();
        return null;
      }
      const body = (await response.json()) as ApiResponse<AuthTokenResponse>;
      setSession(body.data);
      return body.data.accessToken;
    } catch {
      clearSession();
      return null;
    }
  }, [clearSession, setSession]);

  useEffect(() => {
    let active = true;
    fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then(async (response) => {
        if (!active) return;
        if (!response.ok) {
          setAccessToken(null);
          setUser(null);
          return;
        }
        const body = (await response.json()) as ApiResponse<AuthTokenResponse>;
        if (!active) return;
        setAccessToken(body.data.accessToken);
        setUser(body.data.user);
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch(`${getApiBaseUrl()}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } finally {
      clearSession();
      window.location.assign('/login');
    }
  }, [clearSession]);

  const authFetch = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<ApiResponse<T>> => {
      const headers = new Headers(init?.headers);
      if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`);
      }
      try {
        return await apiRequest<T>(path, {
          ...init,
          headers,
          credentials: 'include',
        });
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          const freshToken = await refreshSession();
          if (freshToken) {
            headers.set('Authorization', `Bearer ${freshToken}`);
            return await apiRequest<T>(path, { ...init, headers, credentials: 'include' });
          }
        }
        throw err;
      }
    },
    [accessToken, refreshSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isLoading,
      setSession,
      clearSession,
      logout,
      refreshSession,
      authFetch,
    }),
    [user, accessToken, isLoading, setSession, clearSession, logout, refreshSession, authFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
