import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getPendingMutations } from '../db/indexedDb.js';
import { flushSyncQueue } from '../db/syncManager.js';

const SyncContext = createContext(null);

export function SyncProvider({ children }) {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncInfo, setLastSyncInfo] = useState(null);

  const refreshQueueCount = useCallback(async () => {
    try {
      const items = await getPendingMutations();
      setPendingCount(items.length);
    } catch {
      setPendingCount(0);
    }
  }, []);

  const triggerSync = useCallback(async () => {
    if (!navigator.onLine) return;
    setSyncing(true);
    try {
      const res = await flushSyncQueue();
      setLastSyncInfo({ ...res, at: new Date().toISOString() });
    } catch {
      // retry next online pulse
    } finally {
      setSyncing(false);
      await refreshQueueCount();
    }
  }, [refreshQueueCount]);

  useEffect(() => {
    refreshQueueCount();
    const onOnline = () => {
      setOnline(true);
      triggerSync();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshQueueCount, triggerSync]);

  return (
    <SyncContext.Provider
      value={{ online, pendingCount, syncing, lastSyncInfo, refreshQueueCount, triggerSync }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  return useContext(SyncContext);
}
