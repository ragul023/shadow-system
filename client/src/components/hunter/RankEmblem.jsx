import React from 'react';

export function RankEmblem({ code = 'E', size = 44 }) {
  const short =
    code === 'NATIONAL'
      ? 'NAT'
      : code === 'SHADOW_MONARCH'
      ? 'SM'
      : code === 'MONARCH'
      ? 'MON'
      : code;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 'var(--radius-sm)',
        border: '1px solid rgba(180, 231, 255, 0.72)',
        background: 'linear-gradient(145deg, var(--holo-blue), #1782d3)',
        color: 'var(--pm-ink)',
        boxShadow: '0 0 18px rgba(54, 184, 255, 0.28), inset 0 1px 0 rgba(255,255,255,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--font-display)',
        fontWeight: 400,
        fontSize: short.length > 2 ? size * 0.34 : size * 0.46,
        letterSpacing: '0.02em',
        flexShrink: 0,
      }}
      title={`Rank ${code}`}
    >
      {short}
    </div>
  );
}
