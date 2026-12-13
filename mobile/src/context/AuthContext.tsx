import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getDefaultApiUrl, normalizeApiUrl } from '../config/env';
import {
  api,
  initApiBaseUrl,
  registerUnauthorizedHandler,
  setApiBaseUrl,
} from '../services/api';
import {
  clearAuthStorage,
  getStoredToken,
  getStoredUser,
  setStoredApiUrl,
  setStoredToken,
  setStoredUser,
} from '../services/storage';
import { UserInfo } from '../types/api';

interface AuthContextValue {
  token: string | null;
  user: UserInfo | null;
  isLoading: boolean;
  apiUrl: string;
  signIn: (username: string, password: string) => Promise<void>;
  register: (name: string, username: string, password: string) => Promise<string>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateApiUrl: (nextUrl: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [apiUrl, setApiUrlState] = useState<string>(getDefaultApiUrl());
  const [isLoading, setIsLoading] = useState(true);

  const signOut = useCallback(async () => {
    await clearAuthStorage();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      void signOut();
    });
    return () => registerUnauthorizedHandler(null);
  }, [signOut]);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const resolvedUrl = await initApiBaseUrl();
        const [savedToken, savedUser] = await Promise.all([
          getStoredToken(),
          getStoredUser(),
        ]);

        if (!active) return;
        setApiUrlState(resolvedUrl);
        if (savedToken) {
          setToken(savedToken);
          setUser(savedUser);
          try {
            const me = await api.get<UserInfo>('/auth/me');
            if (active) {
              setUser(me.data);
              await setStoredUser(me.data);
            }
          } catch {
            // Keep cached user if offline; 401 interceptor clears invalid tokens.
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const normalized = username.trim().toLowerCase();
    const formBody = `username=${encodeURIComponent(normalized)}&password=${encodeURIComponent(password)}`;
    const response = await api.post<{ access_token?: string; token?: string }>(
      '/auth/login',
      formBody,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    const accessToken = response.data.access_token || response.data.token;
    if (!accessToken) {
      throw new Error('Backend did not return an access token.');
    }

    await setStoredToken(accessToken);
    setToken(accessToken);

    try {
      const meResponse = await api.get<UserInfo>('/auth/me');
      setUser(meResponse.data);
      await setStoredUser(meResponse.data);
    } catch {
      const fallbackUser: UserInfo = { username: normalized };
      setUser(fallbackUser);
      await setStoredUser(fallbackUser);
    }
  }, []);

  const register = useCallback(async (_name: string, username: string, password: string) => {
    const normalized = username.trim().toLowerCase();
    const email = normalized.includes('@') ? normalized : `${normalized}@example.com`;
    const response = await api.post<{ message?: string }>('/auth/register', {
      username: normalized,
      email,
      password,
    });
    return response.data?.message || 'Registration successful! Please log in.';
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const meResponse = await api.get<UserInfo>('/auth/me');
      setUser(meResponse.data);
      await setStoredUser(meResponse.data);
    } catch {
      // Ignore transient errors
    }
  }, []);

  const updateApiUrl = useCallback(async (nextUrl: string) => {
    const normalized = normalizeApiUrl(nextUrl);
    if (!normalized) {
      await setStoredApiUrl(null);
      const fallback = getDefaultApiUrl();
      setApiBaseUrl(fallback);
      setApiUrlState(fallback);
      return;
    }
    await setStoredApiUrl(normalized);
    setApiBaseUrl(normalized);
    setApiUrlState(normalized);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isLoading,
        apiUrl,
        signIn,
        register,
        signOut,
        refreshUser,
        updateApiUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
