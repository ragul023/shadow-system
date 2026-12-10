import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setCsrfToken } from '../services/apiClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authConfig, setAuthConfig] = useState({
    registrationOpen: false,
  });
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const cfg = await api.get('/auth/config').catch(() => null);
      if (cfg) setAuthConfig(cfg);
      const me = await api.get('/auth/me');
      setUser(me.user);
      setCsrfToken(me.csrfToken);
      return me.user;
    } catch {
      setUser(null);
      setCsrfToken('');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const authenticate = useCallback(
    async (path, payload) => {
      const data = await api.post(path, payload);
      setCsrfToken(data.csrfToken);
      const user = await refreshAuth();
      if (!user) {
        throw new Error(
          'Login was accepted, but the session could not be confirmed. Refresh the page and try again.'
        );
      }
      return user;
    },
    [refreshAuth]
  );

  const login = useCallback(
    (payload) => authenticate('/auth/login', payload),
    [authenticate]
  );
  const register = useCallback(
    (payload) => authenticate('/auth/register', payload),
    [authenticate]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {});
    } finally {
      setUser(null);
      setCsrfToken('');
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, authConfig, loading, refreshAuth, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
