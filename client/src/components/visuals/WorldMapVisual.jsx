import React, { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { useHunter } from '../../context/HunterContext.jsx';

export function WorldMapVisual({ regions = [], selectedId, onSelect, height = 400 }) {
  const { assetUrls } = useHunter();
  const imgSrc = assetUrls?.world_realms || '/assets/Bleach/bleach-thousand-3840x2160-19311.jpg';
  const nodes = useMemo(() => {
    const hq = regions.find((r) => r.slug === 'headquarters') || regions[0];
    return regions.map((r) => {
      // Map stored [-8..8] coordinates cleanly into [10%..90%] viewport space
      const rawX = Number(r.position_x || 0);
      const rawZ = Number(r.position_z || 0);
      const xPct = Math.min(88, Math.max(12, 50 + rawX * 5.2));
      const yPct = Math.min(86, Math.max(14, 50 + rawZ * 5.2));
      return {
        ...r,
        xPct: r.id === hq?.id ? 50 : xPct,
        yPct: r.id === hq?.id ? 50 : yPct,
        isHq: r.id === hq?.id,
      };
    });
  }, [regions]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        overflow: 'hidden',
        background: '#0e151d',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <img
        src={imgSrc}
        alt="World Map Constellation"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.9,
        }}
      />

      {/* Constellation Connection Lines */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        {nodes
          .filter((n) => !n.isHq)
          .map((n) => (
            <line
              key={n.id}
              x1="50"
              y1="50"
              x2={n.xPct}
              y2={n.yPct}
              stroke={n.is_unlocked ? 'rgba(225, 6, 0, 0.36)' : 'rgba(17, 17, 17, 0.14)'}
              strokeWidth="0.35"
              strokeDasharray={n.is_unlocked ? undefined : '1.2 1.2'}
            />
          ))}
      </svg>

      {/* Interactive Realm Nodes */}
      {nodes.map((r) => {
        const isSelected = r.id === selectedId;
        return (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelect?.(r)}
            style={{
              position: 'absolute',
              left: `${r.xPct}%`,
              top: `${r.yPct}%`,
              transform: 'translate(-50%, -50%)',
              background: isSelected
                ? '#e10600'
                : r.is_unlocked
                ? 'rgba(14, 21, 29, 0.92)'
                : 'rgba(14, 21, 29, 0.72)',
              color: isSelected
                ? '#ffffff'
                : r.is_unlocked
                ? '#ffffff'
                : 'rgba(255,255,255,0.48)',
              border: `1px solid ${
                isSelected
                  ? '#e10600'
                  : r.is_unlocked
                  ? 'rgba(255,255,255,0.45)'
                  : 'rgba(255,255,255,0.16)'
              }`,
              borderRadius: '999px',
              padding: r.isHq ? '7px 14px' : '5px 11px',
              fontSize: '0.72rem',
              fontFamily: 'var(--font-mono)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              whiteSpace: 'nowrap',
              transition: 'transform 0.18s ease, background-color 0.2s ease',
              zIndex: isSelected ? 4 : r.isHq ? 3 : 2,
            }}
          >
            {!r.is_unlocked && <Lock size={11} />}
            <span>{r.name}</span>
          </button>
        );
      })}
    </div>
  );
}
