import React, { useMemo } from 'react';
import { useSettings } from '../../context/SettingsContext.jsx';

export function MeteorsOverlay({ count = 10 }) {
  const { settings } = useSettings();
  const meteors = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: `${Math.round(Math.random() * 100)}%`,
        top: `${Math.round(Math.random() * 45)}%`,
        delay: `${(Math.random() * 4).toFixed(2)}s`,
        duration: `${(2.4 + Math.random() * 2.8).toFixed(2)}s`,
      })),
    [count]
  );

  if (settings.reduced_motion || settings.low_performance_mode) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      {meteors.map((m) => (
        <span
          key={m.id}
          className="fx-meteor"
          style={{
            left: m.left,
            top: m.top,
            animationDelay: m.delay,
            animationDuration: m.duration,
          }}
        />
      ))}
    </div>
  );
}
