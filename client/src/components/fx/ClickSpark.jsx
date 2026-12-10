import React, { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useSettings } from '../../context/SettingsContext.jsx';

/**
 * React Bits-style ClickSpark: emits holographic mana sparks on click.
 */
export function ClickSparkLayer({ children }) {
  const { settings } = useSettings();
  const [bursts, setBursts] = useState([]);

  const handleClick = useCallback(
    (e) => {
      if (settings.reduced_motion || settings.low_performance_mode) return;
      const target = e.target;
      if (!target?.closest?.('button, a, .fx-spark-trigger')) return;

      const id = `${Date.now()}_${Math.random()}`;
      setBursts((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 520);
    },
    [settings.reduced_motion, settings.low_performance_mode]
  );

  return (
    <div onClick={handleClick} style={{ minHeight: '100vh' }}>
      {children}
      <div
        aria-hidden="true"
        style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 'var(--z-toast)' }}
      >
        <AnimatePresence>
          {bursts.map((b) => (
            <div key={b.id} style={{ position: 'fixed', left: b.x, top: b.y }}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                return (
                  <motion.span
                    key={deg}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    animate={{
                      x: Math.cos(rad) * 26,
                      y: Math.sin(rad) * 26,
                      opacity: 0,
                      scale: 0.2,
                    }}
                    transition={{ duration: 0.44, ease: 'easeOut' }}
                    style={{
                      position: 'absolute',
                      width: 4,
                      height: 4,
                      borderRadius: '50%',
                      background: deg % 90 === 0 ? '#36b8ff' : '#c7eaff',
                      boxShadow: '0 0 8px rgba(54,184,255,0.75)',
                    }}
                  />
                );
              })}
            </div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
