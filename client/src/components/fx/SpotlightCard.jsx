import React, { useEffect, useRef } from 'react';
import { useSettings } from '../../context/SettingsContext.jsx';

export function SpotlightCard({
  children,
  variant = 'default',
  beam = false,
  tilt = false,
  viewCursor = false,
  className = '',
  style = {},
  onClick,
  ...rest
}) {
  const cardRef = useRef(null);
  const pointerRef = useRef(null);
  const rafRef = useRef(0);
  const { settings } = useSettings();
  const motionOff = settings.reduced_motion || settings.low_performance_mode;

  const spotlightColor =
    variant === 'gold'
      ? 'rgba(245, 196, 107, 0.11)'
      : variant === 'shadow'
      ? 'rgba(139, 92, 246, 0.14)'
      : 'rgba(54, 184, 255, 0.1)';

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el || motionOff) return;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const pointer = pointerRef.current;
      const card = cardRef.current;
      if (!pointer || !card) return;

      const rect = card.getBoundingClientRect();
      const x = pointer.x - rect.left;
      const y = pointer.y - rect.top;
      card.style.setProperty('--mx', `${x}px`);
      card.style.setProperty('--my', `${y}px`);
      if (tilt) {
        const rx = (y / rect.height - 0.5) * -3;
        const ry = (x / rect.width - 0.5) * 3;
        card.style.transform = `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      }
    });
  };

  const handleMouseLeave = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    pointerRef.current = null;
    if (tilt && cardRef.current) cardRef.current.style.transform = 'none';
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
    },
    []
  );

  const variantClass =
    variant === 'glow'
      ? 'holo-panel--glow'
      : variant === 'shadow'
      ? 'holo-panel--shadow'
      : variant === 'gold'
      ? 'holo-panel--gold'
      : '';

  return (
    <div
      ref={cardRef}
      data-cursor={viewCursor ? 'view' : undefined}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      className={`fx-spotlight-card pm-card-hover ${variantClass} ${className}`}
      style={{
        padding: '22px',
        '--spotlight-color': spotlightColor,
        transition: tilt ? 'transform 0.18s ease-out, border-color 0.25s ease' : undefined,
        ...style,
      }}
      {...rest}
    >
      {beam && !motionOff && <div className="fx-border-beam" />}
      {children}
    </div>
  );
}
