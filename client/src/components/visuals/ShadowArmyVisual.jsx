import React from 'react';
import { motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { useHunter } from '../../context/HunterContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

export function ShadowArmyVisual({
  soldiers = [],
  selectedId,
  onSelect,
  height = 360,
}) {
  const { settings } = useSettings();
  const { assetUrls } = useHunter();
  const imgSrc = assetUrls?.shadow_army || '/assets/Bleach/ichigo-kurosaki-3840x2160-27177.jpg';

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
        alt="Gotei 13 Soul Reaper Division"
        initial={settings.reduced_motion ? false : { scale: 1.05, opacity: 0.7 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />

      {/* Interactive Legion Roster Bar */}
      <div
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          bottom: 14,
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        {soldiers.map((s) => {
          const isSelected = s.id === selectedId;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect?.(s)}
              style={{
                background: isSelected
                  ? '#e10600'
                  : 'rgba(14, 21, 29, 0.9)',
                color: isSelected
                  ? '#ffffff'
                  : s.unlocked
                  ? '#ffffff'
                  : 'rgba(255,255,255,0.48)',
                border: `1px solid ${
                  isSelected
                    ? '#e10600'
                    : s.unlocked
                    ? 'rgba(255,255,255,0.4)'
                    : 'rgba(255,255,255,0.16)'
                }`,
                borderRadius: '999px',
                padding: '6px 13px',
                fontSize: '0.74rem',
                fontFamily: 'var(--font-mono)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              {!s.unlocked && <Lock size={11} />}
              <span>{s.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
