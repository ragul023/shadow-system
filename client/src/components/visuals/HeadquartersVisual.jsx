import React from 'react';
import { motion } from 'framer-motion';
import { useHunter } from '../../context/HunterContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

export function HeadquartersVisual({
  hunter,
  equipped = [],
  onPortalSelect,
  height = 370,
}) {
  const { settings } = useSettings();
  const { assetUrls } = useHunter();
  const stage = hunter?.evolution_stage || 1;
  const mainWeapon = equipped.find((e) => e.slot_code === 'main_weapon');
  const imgSrc = assetUrls?.hq_monarch || '/assets/Bleach/ichigo-kurosaki-3840x2160-10531.webp';

  const portals = [
    { label: '01 Quest Board', path: '/quests' },
    { label: '02 Hollows', path: '/dungeons' },
    { label: '03 World Map', path: '/world' },
  ];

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
        alt="Soul Society Command Hall"
        initial={settings.reduced_motion ? false : { scale: 1.06, opacity: 0.7 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={settings.reduced_motion ? undefined : { scale: 1.03 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />

      {/* Top HUD Tag */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span className="sys-badge sys-badge--gold">Stage {stage} Form</span>
        {mainWeapon && <span className="sys-badge">{mainWeapon.name}</span>}
      </div>

      {/* Interactive Editorial Portal Links */}
      <div
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          bottom: 14,
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {portals.map((p) => (
            <button
              key={p.path}
              type="button"
              className="pm-pill-btn"
              onClick={() => onPortalSelect?.(p.path)}
              style={{
                padding: '6px 14px',
                fontSize: '0.75rem',
                background: 'rgba(14, 21, 29, 0.85)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.7rem',
            color: 'rgba(255,255,255,0.68)',
          }}
        >
          {hunter?.rank_name || 'Unseated Soul Reaper'}
        </span>
      </div>
    </div>
  );
}
