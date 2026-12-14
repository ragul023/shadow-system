import React from 'react';
import { motion } from 'framer-motion';
import { useHunter } from '../../context/HunterContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

const THEME_TINTS = {
  ancient_ruins: 'rgba(225, 6, 0, 0.1)',
  shadow_forest: 'rgba(17, 17, 17, 0.12)',
  frozen_dungeon: 'rgba(225, 6, 0, 0.08)',
  dark_castle: 'rgba(184, 13, 13, 0.14)',
  underground_chamber: 'rgba(17, 17, 17, 0.08)',
  mystical_dimension: 'rgba(225, 6, 0, 0.12)',
};

export function DungeonBossVisual({
  theme = 'dark_castle',
  isBoss = false,
  height = 300,
}) {
  const { settings } = useSettings();
  const { assetUrls } = useHunter();
  const tint = THEME_TINTS[theme] || THEME_TINTS.ancient_ruins;
  const imgSrc = isBoss
    ? assetUrls?.boss_arena || '/assets/Bleach/yhwach-bleach-5k-3840x2160-19886.jpg'
    : assetUrls?.dungeon_gate || '/assets/Bleach/sosuke-aizen-black-3840x2160-14622.webp';

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        overflow: 'hidden',
        background: '#0a1016',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <motion.img
        key={imgSrc}
        src={imgSrc}
        alt={isBoss ? 'Boss Encounter Arena' : 'Dimensional Dungeon Gate'}
        initial={settings.reduced_motion ? false : { scale: 1.05, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(circle at 50% 45%, ${tint}, transparent 70%)`,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 12,
          left: 14,
          display: 'flex',
          gap: '8px',
        }}
      >
        <span className="sys-badge sys-badge--gold">
          {isBoss ? 'BOSS ENCOUNTER' : 'INSTANCE GATE'}
        </span>
        <span className="sys-badge">{theme.replace('_', ' ')}</span>
      </div>
    </div>
  );
}
