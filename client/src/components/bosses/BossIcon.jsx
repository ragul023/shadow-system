import React, { useEffect, useState } from 'react';
import { Ghost } from 'lucide-react';

export function BossIcon({ name = 'Boss', size = 76, src = null }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => setImageFailed(false), [src]);

  return (
    <div
      role="img"
      aria-label={`${name} icon`}
      style={{
        width: size,
        height: size,
        flex: `0 0 ${size}px`,
        display: 'grid',
        placeItems: 'center',
        borderRadius: Math.round(size * 0.2),
        border: '1px solid rgba(225,6,0,.55)',
        color: '#ff3c48',
        background: 'radial-gradient(circle at 50% 38%, rgba(225,6,0,.28), transparent 68%), linear-gradient(145deg, #1a1d23, #08090c)',
        boxShadow: 'inset 0 0 22px rgba(225,6,0,.14), 0 0 18px rgba(225,6,0,.12)',
      }}
    >
      {src && !imageFailed ? (
        <img src={src} alt="" onError={() => setImageFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
      ) : (
        <Ghost size={Math.round(size * 0.52)} strokeWidth={1.7} />
      )}
    </div>
  );
}
