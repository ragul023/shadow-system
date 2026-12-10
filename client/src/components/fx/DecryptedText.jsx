import React, { useEffect, useState } from 'react';
import { useSettings } from '../../context/SettingsContext.jsx';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+';

/**
 * React Bits-inspired cyber decryption reveal for system headers and titles.
 */
export function DecryptedText({
  text = '',
  speed = 26,
  className = '',
  style = {},
}) {
  const { settings } = useSettings();
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (settings.reduced_motion || !text) {
      setDisplay(text);
      return;
    }

    let iteration = 0;
    const id = setInterval(() => {
      const next = text
        .split('')
        .map((ch, idx) => {
          if (ch === ' ') return ' ';
          if (idx < iteration) return text[idx];
          return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        })
        .join('');
      setDisplay(next);
      iteration += 0.75;
      if (iteration >= text.length) {
        setDisplay(text);
        clearInterval(id);
      }
    }, speed);

    return () => clearInterval(id);
  }, [text, speed, settings.reduced_motion]);

  return (
    <span className={className} style={style}>
      {display}
    </span>
  );
}
