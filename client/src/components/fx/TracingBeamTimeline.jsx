import React, { useRef } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { useSettings } from '../../context/SettingsContext.jsx';

/**
 * Aceternity-inspired TracingBeamTimeline:
 * Scroll-linked vertical holographic beam illuminating chapters and milestones.
 */
export function TracingBeamTimeline({ children }) {
  const containerRef = useRef(null);
  const { settings } = useSettings();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 80%', 'end 40%'],
  });
  const scaleY = useSpring(scrollYProgress, { stiffness: 200, damping: 30 });

  return (
    <div
      ref={containerRef}
      style={{ position: 'relative', paddingLeft: '28px' }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '9px',
          top: 8,
          bottom: 8,
          width: '2px',
          background: 'rgba(54, 184, 255, 0.18)',
          borderRadius: '999px',
        }}
      >
        {!settings.reduced_motion && !settings.low_performance_mode && (
          <motion.div
            style={{
              width: '100%',
              height: '100%',
              transformOrigin: 'top',
              scaleY,
              background: 'linear-gradient(180deg, #36b8ff, #bba8ff, rgba(255,255,255,0.35))',
              boxShadow: '0 0 12px rgba(54, 184, 255, 0.65)',
              borderRadius: '999px',
            }}
          />
        )}
      </div>
      {children}
    </div>
  );
}
