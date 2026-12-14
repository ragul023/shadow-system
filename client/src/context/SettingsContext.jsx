import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { soundEngine } from '../audio/soundEngine.js';
import { DEFAULT_BGM_TRACK } from '../audio/bgmTracks.js';
import { api } from '../services/apiClient.js';

const DEFAULT_SETTINGS = {
  audio_enabled: true,
  autoplay_audio: true,
  reduced_audio: false,
  master_volume: 0.7,
  music_volume: 0.55,
  bgm_track: DEFAULT_BGM_TRACK,
  sfx_volume: 0.8,
  cinematics_enabled: true,
  reduced_motion: false,
  low_performance_mode: false,
  graphics_quality: 'medium',
  fallback_2d_mode: false,
  notifications_in_app: true,
  notifications_browser: false,
  notifications_streak: true,
  streak_reminder_time: '21:00',
  ai_mentor_enabled: true,
  ai_tone: 'balanced',
  privacy_lock: true,
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const loadSettings = useCallback(async () => {
    try {
      const data = await api.get('/settings');
      if (data) {
        setSettings((prev) => ({ ...prev, ...data }));
        soundEngine.updateSettings(data);
      }
    } catch {
      // offline or unauthenticated
    }
  }, []);

  const updateSettings = useCallback(async (patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      soundEngine.updateSettings(next);
      return next;
    });
    if (patch.audio_enabled === true) {
      void soundEngine.unlock();
    }
    try {
      const saved = await api.patch('/settings', patch);
      setSettings((prev) => ({ ...prev, ...saved }));
      soundEngine.updateSettings(saved);
    } catch {
      // queued or handled
    }
  }, []);

  useEffect(() => {
    if (!settings.audio_enabled) return undefined;

    const unlockAudio = () => {
      void soundEngine.unlock();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };

    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [settings.audio_enabled]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (settings.reduced_motion || prefersReduced) {
      document.body.classList.add('reduced-motion');
    } else {
      document.body.classList.remove('reduced-motion');
    }
  }, [settings.reduced_motion]);

  return (
    <SettingsContext.Provider value={{ settings, loadSettings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
