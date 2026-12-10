import React from 'react';
import { motion } from 'framer-motion';

export function ShimmerButton({
  children,
  variant = 'blue',
  className = '',
  style = {},
  disabled = false,
  type = 'button',
  onClick,
  ...rest
}) {
  const variantCls =
    variant === 'gold'
      ? 'fx-shimmer-btn--gold'
      : variant === 'shadow'
      ? 'fx-shimmer-btn--shadow'
      : '';

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      className={`fx-shimmer-btn ${variantCls} ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
