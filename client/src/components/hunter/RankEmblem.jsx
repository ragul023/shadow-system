import React from 'react';

export function RankEmblem({ code = 'E', size = 44 }) {
  const stages = {
    E: 1,
    D: 2,
    C: 3,
    B: 4,
    A: 5,
    S: 6,
    NATIONAL: 7,
    SS: 8,
    SSS: 9,
    MONARCH: 10,
    SHADOW_MONARCH: 11,
    HORN_OF_SALVATION: 12,
    HORN_TRUE_BANKAI: 13,
  };
  const stage = stages[code];
  const short = stage ? String(stage).padStart(2, '0') : code;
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
      title={stage ? `Soul Reaper form stage ${stage}` : `Rank ${code}`}
    >
      {short}
    </div>
  );
}
