import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { deleteLocalCache, loadLocalCache, saveLocalCache, clearLocalCachePrefix } from '../db/indexedDb.js';
import { api, setApiCacheScope, setCsrfToken } from '../services/apiClient.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);

  const refreshAuth = useCallback(async () => {
    try {
      const me = await api.get('/auth/me');
      setApiCacheScope(me.user.id);
      setUser(me.user);
      setOfflineMode(false);
      setCsrfToken(me.csrfToken);
      void saveLocalCache('offline-auth-user', me.user).catch(() => {});
      return me.user;
    } catch (error) {
      const mayUseOfflineSession = !navigator.onLine || error instanceof TypeError || error.status >= 500;
      const cachedUser = mayUseOfflineSession
        ? await loadLocalCache('offline-auth-user').catch(() => null)
        : null;
      if (cachedUser?.id) {
        setApiCacheScope(cachedUser.id);
        setUser(cachedUser);
        setOfflineMode(true);
        setCsrfToken('');
        return cachedUser;
      }
      if (error.status === 401) {
        await deleteLocalCache('offline-auth-user').catch(() => {});
      }
      setUser(null);
      setCsrfToken('');
      setApiCacheScope(null);
      setOfflineMode(!navigator.onLine);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (!user) return undefined;
    const revalidateWhenOnline = () => { void refreshAuth(); };
    window.addEventListener('online', revalidateWhenOnline);
    return () => window.removeEventListener('online', revalidateWhenOnline);
  }, [user?.id, refreshAuth]);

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

  const logout = useCallback(async () => {
    const userId = user?.id;
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Local access must still be cleared when signing out offline.
    }
    setUser(null);
    setOfflineMode(false);
    setCsrfToken('');
    setApiCacheScope(null);
    await deleteLocalCache('offline-auth-user').catch(() => {});
    if (userId) await clearLocalCachePrefix(`api:${userId}:`).catch(() => {});
  }, [user?.id]);

  return (
    <AuthContext.Provider
      value={{ user, loading, offlineMode, refreshAuth, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
