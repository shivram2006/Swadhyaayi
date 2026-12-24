import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { User, Institution } from '../types/auth';

interface AuthContextType {
  user: User | null;
  institution: Institution | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User | null>;
  registerStudent: (data: any) => Promise<User | null>;
  registerInstitution: (data: any) => Promise<void>;
  markSubscribed: (plan: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Configure Axios Defaults (same-origin /api/v1 proxy avoids cross-host cookie issues)
axios.defaults.baseURL = import.meta.env.VITE_API_URL || '/api/v1';
axios.defaults.withCredentials = true;

const SESSION_FLAG_KEY = 'sw_has_session';

// Access token & CSRF token live strictly in memory (never in localStorage)
let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function getCsrfHeader(): Record<string, string> {
  const csrf = inMemoryCsrfToken || readCookie('csrfToken');
  return csrf ? { 'X-CSRF-Token': csrf } : {};
}

function applyAccessToken(nextToken: string | null) {
  inMemoryAccessToken = nextToken;
  if (nextToken) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${nextToken}`;
  } else {
    delete axios.defaults.headers.common['Authorization'];
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [institution, setInstitution] = useState<Institution | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const setToken = useCallback((nextToken: string | null) => {
    applyAccessToken(nextToken);
    setTokenState(nextToken);
  }, []);

  const hydrateMe = useCallback(async () => {
    const res = await axios.get('/auth/me');
    if (res.data?.success) {
      const u = res.data.data.user;
      setUser({
        id: u._id || u.id,
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        role: u.role,
        institutionId: u.institutionId,
        isSubscribed: !!u.isSubscribed,
        subscriptionPlan: u.subscriptionPlan,
        rollNumber: u.rollNumber,
        departmentId: u.departmentId?._id || u.departmentId,
        batchId: u.batchId?._id || u.batchId,
        classId: u.classId?._id || u.classId,
        metrics: u.metrics,
      });
      setInstitution(res.data.data.institution);
    }
  }, []);

  // Silent token refresh interceptor on 401 responses (uses HttpOnly cookie + CSRF header)
  useEffect(() => {
    let refreshPromise: Promise<string | null> | null = null;

    const interceptorId = axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;
        const status = error.response?.status;
        const url: string = originalRequest?.url || '';

        if (
          status === 401 &&
          originalRequest &&
          !originalRequest._retry &&
          !url.includes('/auth/login') &&
          !url.includes('/auth/refresh-token') &&
          !url.includes('/auth/register-institution') &&
          !url.includes('/auth/register-student')
        ) {
          originalRequest._retry = true;

          try {
            if (!refreshPromise) {
              refreshPromise = axios
                .post('/auth/refresh-token', {}, { headers: getCsrfHeader() })
                .then((res) => {
                  const newAccessToken = res.data?.data?.accessToken;
                  if (res.data?.data?.csrfToken) {
                    inMemoryCsrfToken = res.data.data.csrfToken;
                  }
                  if (newAccessToken) {
                    setToken(newAccessToken);
                    return newAccessToken;
                  }
                  return null;
                })
                .finally(() => {
                  refreshPromise = null;
                });
            }

            const newToken = await refreshPromise;
            if (newToken) {
              originalRequest.headers = originalRequest.headers || {};
              originalRequest.headers['Authorization'] = `Bearer ${newToken}`;
              return axios(originalRequest);
            }
          } catch {
            inMemoryCsrfToken = null;
            try { localStorage.removeItem(SESSION_FLAG_KEY); } catch {}
            setToken(null);
            setUser(null);
            setInstitution(null);
          }
        }

        // Attach friendly retry message for transient rate-limit, service unavailable & network errors
        if (!error.response) {
          error.userMessage = 'Network connection lost. Please check your internet and try again.';
        } else if (status === 429) {
          const retryAfter = Number(error.response.headers?.['retry-after']);
          error.userMessage =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? `Too many requests. Please wait ${Math.ceil(retryAfter)}s and try again.`
              : 'Too many requests. Please wait a moment and try again.';
        } else if (status === 503) {
          error.userMessage =
            error.response?.data?.error?.message ||
            'Service is temporarily unavailable or waking up. Please retry in a few seconds.';
        }

        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.response.eject(interceptorId);
    };
  }, [setToken]);

  // Restore session seamlessly on page reload using HttpOnly refresh cookie + CSRF token
  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      try {
        // Attempt silent refresh if CSRF cookie exists OR non-sensitive session flag is set
        let csrfCookie = readCookie('csrfToken');
        let hasSessionFlag = false;
        try { hasSessionFlag = localStorage.getItem(SESSION_FLAG_KEY) === '1'; } catch {}
        if (!csrfCookie && !hasSessionFlag) {
          if (!cancelled) setIsLoading(false);
          return;
        }
        if (!csrfCookie && hasSessionFlag) {
          const csrfRes = await axios.get('/auth/csrf-token');
          csrfCookie = csrfRes.data?.data?.csrfToken || readCookie('csrfToken');
        }
        if (!csrfCookie) {
          if (!cancelled) setIsLoading(false);
          return;
        }
        inMemoryCsrfToken = csrfCookie;
        const refreshRes = await axios.post('/auth/refresh-token', {}, { headers: getCsrfHeader() });
        const nextToken = refreshRes.data?.data?.accessToken;
        if (refreshRes.data?.data?.csrfToken) {
          inMemoryCsrfToken = refreshRes.data.data.csrfToken;
        }
        if (nextToken && !cancelled) {
          setToken(nextToken);
          await hydrateMe();
        }
      } catch {
        if (!cancelled) {
          inMemoryCsrfToken = null;
          try { localStorage.removeItem(SESSION_FLAG_KEY); } catch {}
          setToken(null);
          setUser(null);
          setInstitution(null);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, [hydrateMe, setToken]);

  const login = async (email: string, password: string): Promise<User | null> => {
    setIsLoading(true);
    try {
      const res = await axios.post('/auth/login', { email, password });
      if (res.data.success) {
        const { user: userData, tokens, csrfToken } = res.data.data;
        if (csrfToken) inMemoryCsrfToken = csrfToken;
        try { localStorage.setItem(SESSION_FLAG_KEY, '1'); } catch {}
        setToken(tokens.accessToken);
        setUser(userData);
        try {
          await hydrateMe();
        } catch {
          // Non-fatal; user state already populated from login response
        }
        return userData;
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const registerStudent = async (data: any): Promise<User | null> => {
    setIsLoading(true);
    try {
      const res = await axios.post('/auth/register-student', data);
      if (res.data.success) {
        const { user: userData, institution: instData, tokens, csrfToken } = res.data.data;
        if (csrfToken) inMemoryCsrfToken = csrfToken;
        try { localStorage.setItem(SESSION_FLAG_KEY, '1'); } catch {}
        setToken(tokens.accessToken);
        setUser(userData);
        setInstitution(instData);
        return userData;
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  const registerInstitution = async (data: any) => {
    setIsLoading(true);
    try {
      const res = await axios.post('/auth/register-institution', data);
      if (res.data.success) {
        const { user: userData, institution: instData, tokens, csrfToken } = res.data.data;
        if (csrfToken) inMemoryCsrfToken = csrfToken;
        try { localStorage.setItem(SESSION_FLAG_KEY, '1'); } catch {}
        setToken(tokens.accessToken);
        setUser(userData);
        setInstitution(instData);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await axios.post('/auth/logout', {}, { headers: getCsrfHeader() });
    } catch {
      // Ignore logout errors
    } finally {
      inMemoryCsrfToken = null;
      try { localStorage.removeItem(SESSION_FLAG_KEY); } catch {}
      setToken(null);
      setUser(null);
      setInstitution(null);
    }
  };

  const markSubscribed = (plan: string) => {
    setUser((prev) => (prev ? { ...prev, isSubscribed: true, subscriptionPlan: plan } : prev));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        institution,
        token: inMemoryAccessToken || token,
        isAuthenticated: !!user,
        isLoading,
        login,
        registerStudent,
        registerInstitution,
        markSubscribed,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
