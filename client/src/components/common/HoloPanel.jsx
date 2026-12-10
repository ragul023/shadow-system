import React from 'react';

export function HoloPanel({
  children,
  variant = 'default',
  scanline = false,
  className = '',
  style = {},
  ...rest
}) {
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
      className={`holo-panel ${variantClass} ${scanline ? 'holo-scanline' : ''} ${className}`}
      style={{ padding: '18px', ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}
