import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, Crown, AlertTriangle } from 'lucide-react';
import { useHunter } from '../../context/HunterContext.jsx';

export function ToastStack() {
  const { toasts } = useHunter();

  return (
    <div
      aria-live="polite"
      style={{
        position: 'fixed',
        right: '18px',
        bottom: '80px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        zIndex: 'var(--z-toast)',
        maxWidth: '340px',
        width: 'calc(100vw - 36px)',
        pointerEvents: 'none',
      }}
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const isGold = t.tone === 'gold';
          const isWarn = t.tone === 'warn';
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.95 }}
              className={`holo-panel ${isGold ? 'holo-panel--gold' : 'holo-panel--glow'}`}
              style={{
                padding: '12px 14px',
                pointerEvents: 'auto',
                display: 'flex',
                gap: '10px',
                alignItems: 'flex-start',
              }}
            >
              <div style={{ marginTop: 2, color: isWarn ? 'var(--warning)' : 'var(--pm-yellow)' }}>
                {isGold ? <Crown size={18} /> : isWarn ? <AlertTriangle size={18} /> : <Sparkles size={18} />}
              </div>
              <div>
                <div className="system-title" style={{ fontSize: '0.84rem' }}>
                  {t.title}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {t.message}
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
