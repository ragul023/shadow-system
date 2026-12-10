import React from 'react';
import { useLocation } from 'react-router-dom';
import { useSettings } from '../../context/SettingsContext.jsx';

const BACKDROP_BY_PATH = {
  '/opening': 'opening',
  '/quests': 'quests',
  '/campaigns': 'quests',
  '/world': 'world',
  '/dungeons': 'dungeons',
  '/inventory': 'inventory',
  '/army': 'inventory',
};

export function AuroraSystemBackdrop() {
  const { settings } = useSettings();
  const { pathname } = useLocation();
  const disabled = settings.reduced_motion || settings.low_performance_mode;
  const scene = BACKDROP_BY_PATH[pathname] || 'default';

  return (
    <div
      className={`pm-orbs-backdrop pm-orbs-backdrop--${scene}${disabled ? ' pm-orbs-backdrop--static' : ''}`}
      aria-hidden="true"
    />
  );
}
