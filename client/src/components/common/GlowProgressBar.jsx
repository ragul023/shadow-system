import React from 'react';

export function GlowProgressBar({
  value = 0,
  max = 100,
  color = 'var(--pm-yellow)',
  height = 5,
  label,
  sublabel,
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div>
      {(label || sublabel) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.78rem',
            marginBottom: '6px',
            color: 'var(--text-secondary)',
          }}
        >
          <span>{label}</span>
          <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
            {sublabel}
          </span>
        </div>
      )}
      <div
        style={{
          width: '100%',
          height,
          borderRadius: '999px',
          background: 'rgba(17, 17, 17, 0.1)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            borderRadius: '999px',
            background: color,
            transition: 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </div>
    </div>
  );
}
