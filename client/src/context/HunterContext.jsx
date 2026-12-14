import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine.js';
import { loadLocalCache, saveLocalCache } from '../db/indexedDb.js';
import { api } from '../services/apiClient.js';
import { bleachRank, themeHunterData } from '../config/bleachTheme.js';

const HunterContext = createContext(null);

export function HunterProvider({ children }) {
  const [hunterData, setHunterData] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [activeCinematic, setActiveCinematic] = useState(null);
  const [designAssets, setDesignAssets] = useState([]);
  const [assetUrls, setAssetUrls] = useState({});
  const cacheHydratedRef = useRef(false);

  const refreshAssets = useCallback(async () => {
    try {
      const data = await api.get('/assets');
      const slots = data?.slots || [];
      setDesignAssets(slots);
      const map = {};
      for (const s of slots) {
        if (s.activeUrl) map[s.key] = s.activeUrl;
      }
      setAssetUrls(map);
      await saveLocalCache('designAssets', slots);
      return slots;
    } catch {
      const cached = await loadLocalCache('designAssets');
      if (cached) {
        setDesignAssets(cached);
        const map = {};
        for (const s of cached) {
          if (s.activeUrl) map[s.key] = s.activeUrl;
        }
        setAssetUrls(map);
      }
      return cached || [];
    }
  }, []);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const refreshHunter = useCallback(async () => {
    let networkDataApplied = false;
    if (!cacheHydratedRef.current) {
      cacheHydratedRef.current = true;
      void loadLocalCache('hunterData').then((cached) => {
        if (cached && !networkDataApplied) setHunterData(themeHunterData(cached));
      }).catch(() => {});
    }
    try {
      const response = await api.get('/hunter');
      const h = themeHunterData(response);
      networkDataApplied = true;
      setHunterData(h);
      void saveLocalCache('hunterData', h).catch(() => {});
      void refreshAssets();
      void api.get('/notifications').then((n) => {
        setNotifications(n.notifications || []);
        setUnreadCount(n.unreadCount || 0);
      }).catch(() => {});

      if (h?.hunter?.pending_rank_up_cinematic) {
        setActiveCinematic({
          type: 'rank_up',
          rank: {
            code: h.hunter.rank_code,
            name: h.hunter.rank_name,
            title: h.hunter.rank_title,
            color: h.hunter.rank_color,
            evolutionStage: h.hunter.evolution_stage,
          },
        });
      }
      return h;
    } catch {
      const cached = await loadLocalCache('hunterData');
      const themedCache = themeHunterData(cached);
      if (themedCache) setHunterData(themedCache);
      return themedCache;
    }
  }, [refreshAssets]);

  const handleRewardFeedback = useCallback(
    (reward) => {
      if (!reward) return;
      if (reward.rankedUp && reward.newRank) {
        soundEngine.playSfx('rank_up');
        setActiveCinematic({
          type: 'rank_up',
          rank: {
            code: reward.newRank.code,
            ...bleachRank(reward.newRank.code, reward.newRank.name, reward.newRank.title),
            color: reward.newRank.color_hex,
            evolutionStage: reward.newRank.evolution_stage,
          },
        });
      } else if (reward.levelState?.levelsGained > 0) {
        soundEngine.playSfx('level_up');
        pushToast({
          tone: 'gold',
          title: `LEVEL UP — LEVEL ${reward.levelState.level}`,
          message: `+${reward.levelState.statPointsGained} Stat Points earned.`,
        });
      } else {
        soundEngine.playSfx('quest_complete');
        pushToast({
          tone: 'blue',
          title: `+${reward.xpEarned} XP  •  +${reward.currencyEarned} Gold`,
          message: reward.explanation?.antiFarmNote || 'Progression recorded.',
        });
      }
    },
    [pushToast]
  );

  const acknowledgeRankUp = useCallback(async () => {
    setActiveCinematic(null);
    try {
      await api.patch('/hunter', { acknowledgeRankUp: true });
    } catch {
      // ignore
    }
  }, []);

  return (
    <HunterContext.Provider
      value={{
        hunterData,
        notifications,
        unreadCount,
        toasts,
        activeCinematic,
        setActiveCinematic,
        pushToast,
        refreshHunter,
        refreshAssets,
        designAssets,
        assetUrls,
        handleRewardFeedback,
        acknowledgeRankUp,
      }}
    >
      {children}
    </HunterContext.Provider>
  );
}

export function useHunter() {
  return useContext(HunterContext);
}
