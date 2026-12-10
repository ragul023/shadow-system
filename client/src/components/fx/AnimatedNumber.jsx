import React, { useEffect, useRef, useState } from 'react';
import { useSettings } from '../../context/SettingsContext.jsx';

/**
 * Magic UI NumberTicker: smoothly rolls numeric telemetry values on change.
 */
export function AnimatedNumber({ value = 0, decimals = 0, prefix = '', suffix = '' }) {
  const target = Number(value) || 0;
  const { settings } = useSettings();
  const [shown, setShown] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (settings.reduced_motion || settings.low_performance_mode) {
      currentRef.current = target;
      setShown(target);
      return;
    }

    const start = currentRef.current;
    const diff = target - start;
    if (Math.abs(diff) < 0.001) return;

    const startTime = performance.now();
    const duration = 650;
    let raf;

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = start + diff * eased;
      currentRef.current = val;
      setShown(val);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        currentRef.current = target;
        setShown(target);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, settings.reduced_motion, settings.low_performance_mode]);

  const formatted =
    decimals > 0
      ? shown.toFixed(decimals)
      : Math.round(shown).toLocaleString();

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
