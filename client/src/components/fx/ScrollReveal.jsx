import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useSettings } from '../../context/SettingsContext.jsx';

const VARIANTS = {
  fadeUp: {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0 },
  },
  chromatic: {
    hidden: { opacity: 0, y: 18 },
    visible: { opacity: 1, y: 0 },
  },
  scaleIn: {
    hidden: { opacity: 0, scale: 0.97 },
    visible: { opacity: 1, scale: 1 },
  },
  slideLeft: {
    hidden: { opacity: 0, x: 20 },
    visible: { opacity: 1, x: 0 },
  },
  slideRight: {
    hidden: { opacity: 0, x: -20 },
    visible: { opacity: 1, x: 0 },
  },
  flipUp: {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0 },
  },
};

export function ScrollReveal({
  children,
  preset = 'chromatic',
  delay = 0,
  duration = 0.34,
  className = '',
  style = {},
  animationKey = 'default',
}) {
  const { settings } = useSettings();
  if (settings.reduced_motion || settings.low_performance_mode) {
    return (
      <div key={animationKey} className={className} style={style}>
        {children}
      </div>
    );
  }

  const v = VARIANTS[preset] || VARIANTS.chromatic;

  return (
    <motion.div
      key={animationKey}
      className={className}
      style={style}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
      variants={v}
      transition={{
        duration,
        delay,
        ease: [0.16, 1, 0.3, 1],
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Lightweight GPU intersection reveal (no GSAP ScrollTrigger scroll listener overhead).
 */
export function GsapScrollSection({ children, className = '', style = {}, animationKey = 'default' }) {
  const ref = useRef(null);
  const { settings } = useSettings();

  useEffect(() => {
    const el = ref.current;
    if (!el || settings.reduced_motion || settings.low_performance_mode) return;
    el.style.opacity = '0';
    el.style.transform = 'translate3d(0, 16px, 0)';
    el.style.transition = 'opacity 0.38s cubic-bezier(0.16, 1, 0.3, 1), transform 0.38s cubic-bezier(0.16, 1, 0.3, 1)';

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.style.opacity = '1';
          el.style.transform = 'translate3d(0, 0, 0)';
          obs.disconnect();
        }
      },
      { threshold: 0.06 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [settings.reduced_motion, settings.low_performance_mode, animationKey]);

  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}

export function StaggerGrid({ children, className = '', style = {}, animationKey = 'default' }) {
  const { settings } = useSettings();
  const contentKey = animationKey === 'default' ? React.Children.count(children) : animationKey;
  if (settings.reduced_motion || settings.low_performance_mode) {
    return (
      <div key={contentKey} className={className} style={style}>
        {children}
      </div>
    );
  }
  return (
    <motion.div
      key={contentKey}
      className={className}
      style={style}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.05 }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.04 },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className = '', style = {} }) {
  const { settings } = useSettings();
  if (settings.reduced_motion || settings.low_performance_mode) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }
  return (
    <motion.div
      className={className}
      style={style}
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] },
        },
      }}
    >
      {children}
    </motion.div>
  );
}
