import React, { useMemo } from 'react';
import { Globe, Lock } from 'lucide-react';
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
        borderRadius: 12,
        boxShadow: 'inset 0 0 70px rgba(0,0,0,.52), 0 12px 30px rgba(0,0,0,.22)',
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
          opacity: 0.62,
          filter: 'grayscale(.5) contrast(1.08)',
        }}
      />
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'linear-gradient(135deg, rgba(5,8,12,.18), rgba(5,8,12,.52)), radial-gradient(ellipse at center, transparent 25%, rgba(0,0,0,.46) 100%)' }} />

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
              stroke={n.is_unlocked ? 'rgba(225, 6, 0, 0.72)' : 'rgba(255, 255, 255, 0.30)'}
              strokeWidth={n.id === selectedId ? '0.7' : '0.4'}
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
                ? 'linear-gradient(135deg, #e10600, #720600)'
                : r.is_unlocked
                ? 'linear-gradient(145deg, rgba(15,18,22,.96), rgba(5,7,10,.92))'
                : 'rgba(17,20,25,.82)',
              color: isSelected ? '#fff' : r.is_unlocked ? '#f6f2ed' : 'rgba(232,232,232,.48)',
              border: `1px solid ${
                isSelected
                  ? '#e10600'
                  : r.is_unlocked
                  ? 'rgba(225,6,0,0.64)'
                  : 'rgba(255,255,255,0.22)'
              }`,
              borderRadius: '7px 12px 7px 12px',
              padding: r.isHq ? '8px 15px' : '6px 11px',
              fontSize: '0.73rem',
              fontFamily: 'var(--font-mono)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              whiteSpace: 'nowrap',
              boxShadow: isSelected ? '0 0 22px rgba(225,6,0,.55)' : r.is_unlocked ? '0 4px 18px rgba(0,0,0,.45)' : 'none',
              backdropFilter: 'blur(6px)',
              transition: 'transform 0.18s ease, background-color 0.2s ease, box-shadow .2s ease',
              zIndex: isSelected ? 4 : r.isHq ? 3 : 2,
            }}
          >
            {r.is_unlocked ? <Globe size={11} color={isSelected ? '#fff' : '#ff3640'} /> : <Lock size={11} />}
            <span>{r.name}</span>
            {!r.is_unlocked && <span style={{ opacity: .72, fontSize: '.62rem' }}>R{r.required_rank_order}</span>}
          </button>
        );
      })}
    </div>
  );
}
