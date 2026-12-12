import React from 'react';
import { motion } from 'framer-motion';
import { useHunter } from '../../context/HunterContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

export function InventoryVisual({
  hunter,
  equipped = [],
  previewStage,
  stance = 'idle',
  height = 360,
}) {
  const { settings } = useSettings();
  const { assetUrls } = useHunter();
  const stage = previewStage || hunter?.evolution_stage || 1;
  const imgSrc = assetUrls?.hunter_loadout || '/assets/Bleach/rukia-kuchiki-3840x2160-10498.png';

  const stanceAnimate = settings.reduced_motion
    ? {}
    : stance === 'combat'
    ? { scale: [1, 1.03, 1], rotate: [0, -1.2, 0] }
    : stance === 'victory'
    ? { y: [0, -8, 0], scale: [1, 1.02, 1] }
    : { y: [0, -3, 0] };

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
        src={imgSrc}
        alt="Soul Reaper Zanpakuto Loadout"
        animate={stanceAnimate}
        transition={{ duration: stance === 'combat' ? 1.4 : 3.2, repeat: Infinity, ease: 'easeInOut' }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
        }}
      />

      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          display: 'flex',
          gap: '6px',
          flexWrap: 'wrap',
        }}
      >
        <span className="sys-badge sys-badge--gold">Evolution Stage {stage}</span>
        <span className="sys-badge">{stance.toUpperCase()} STANCE</span>
      </div>

      <div
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          right: 12,
          display: 'flex',
          gap: '6px',
          flexWrap: 'wrap',
        }}
      >
        {equipped.map((item) => (
          <span
            key={item.slot_code}
            className="sys-badge"
            style={{ background: 'rgba(14, 21, 29, 0.88)' }}
          >
            {item.name}
            {item.upgrade_level ? ` +${item.upgrade_level}` : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
