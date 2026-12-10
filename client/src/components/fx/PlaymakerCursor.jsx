import React, { useEffect, useRef } from 'react';
import { useSettings } from '../../context/SettingsContext.jsx';

/**
 * Zero-rerender custom crosshair cursor driven purely by DOM refs and idle-pausing rAF.
 */
export function PlaymakerCursor() {
  const { settings } = useSettings();
  const ringRef = useRef(null);
  const dotRef = useRef(null);

  const disabled =
    settings.reduced_motion ||
    settings.low_performance_mode ||
    (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);

  useEffect(() => {
    if (disabled) return;

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;
    let hasPointer = false;
    let rafId = 0;
    let currentMode = 'default';

    const animateRing = () => {
      ringX += (mouseX - ringX) * 0.28;
      ringY += (mouseY - ringY) * 0.28;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0)`;
      }
      if (Math.abs(mouseX - ringX) > 0.3 || Math.abs(mouseY - ringY) > 0.3) {
        rafId = requestAnimationFrame(animateRing);
      } else {
        rafId = 0;
      }
    };

    const setMode = (nextMode) => {
      if (currentMode === nextMode) return;
      currentMode = nextMode;
      const ring = ringRef.current;
      const dot = dotRef.current;
      if (!ring) return;
      ring.classList.toggle('pm-cursor-ring--link', nextMode === 'link');
      ring.classList.toggle('pm-cursor-ring--view', nextMode === 'view');
      ring.textContent = nextMode === 'view' ? 'View' : '';
      if (dot) dot.style.display = nextMode === 'view' ? 'none' : 'block';
    };

    const onMove = (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!hasPointer) {
        hasPointer = true;
        ringX = mouseX;
        ringY = mouseY;
        ringRef.current?.classList.add('pm-cursor-ring--visible');
        dotRef.current?.classList.add('pm-cursor-dot--visible');
      }

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      }

      const target = e.target;
      const nextMode = target?.closest?.('[data-cursor="view"]')
        ? 'view'
        : target?.closest?.('a, button, [role="button"], select, input')
        ? 'link'
        : 'default';
      setMode(nextMode);

      if (!rafId) rafId = requestAnimationFrame(animateRing);
    };

    const onLeave = () => {
      hasPointer = false;
      ringRef.current?.classList.remove('pm-cursor-ring--visible');
      dotRef.current?.classList.remove('pm-cursor-dot--visible');
      setMode('default');
      cancelAnimationFrame(rafId);
      rafId = 0;
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <>
      <div ref={ringRef} aria-hidden="true" className="pm-cursor-ring" />
      <div ref={dotRef} aria-hidden="true" className="pm-cursor-dot" />
    </>
  );
}
