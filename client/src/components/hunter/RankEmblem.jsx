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
        border: '1px solid rgba(17, 17, 17, 0.24)',
        background: 'linear-gradient(145deg, #e10600, #8f0804)',
        color: 'var(--pm-ink)',
        boxShadow: '0 0 18px rgba(225, 6, 0, 0.24), inset 0 1px 0 rgba(255,255,255,0.4)',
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
