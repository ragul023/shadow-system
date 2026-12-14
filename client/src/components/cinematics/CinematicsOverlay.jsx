import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { motion } from 'framer-motion';
import { Sparkles, Crown, SkipForward } from 'lucide-react';
import { useHunter } from '../../context/HunterContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { DecryptedText, LottieSystemPulse, ShimmerButton } from '../fx/index.js';
import { BossIcon } from '../bosses/BossIcon.jsx';

export function CinematicsOverlay() {
  const { activeCinematic, setActiveCinematic, acknowledgeRankUp } = useHunter();
  const { settings } = useSettings();
  const glowRef = useRef(null);

  useEffect(() => {
    if (!activeCinematic || settings.reduced_motion || settings.low_performance_mode) return;
    if (glowRef.current) {
      gsap.fromTo(
        glowRef.current,
        { scale: 0.65, opacity: 0 },
        { scale: 1.05, opacity: 1, duration: 1.1, ease: 'power3.out' }
      );
    }
  }, [activeCinematic, settings.low_performance_mode, settings.reduced_motion]);

  if (!activeCinematic || !settings.cinematics_enabled) return null;

  const dismiss = () => {
    if (activeCinematic.type === 'rank_up') {
      acknowledgeRankUp();
    } else {
      setActiveCinematic(null);
    }
  };

  const isRankUp = activeCinematic.type === 'rank_up';
  const isBoss = activeCinematic.type === 'boss_victory';
  const accent = '#e10600';
  const motionDisabled = settings.reduced_motion || settings.low_performance_mode;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-cinematic)',
        background: 'rgba(255, 255, 255, 0.96)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <motion.div
        ref={glowRef}
        initial={motionDisabled ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        className="holo-panel holo-panel--glow"
        style={{
          maxWidth: '560px',
          width: '100%',
          padding: '40px 30px',
          borderColor: accent,
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '14px',
            marginBottom: '18px',
          }}
        >
          <LottieSystemPulse size={64} />
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: '50%',
              border: `2px solid ${accent}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 0 32px ${accent}66`,
              color: accent,
            }}
          >
            {isRankUp || isBoss ? <Crown size={32} /> : <Sparkles size={32} />}
          </div>
        </div>

        {isBoss && <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
          <BossIcon name={activeCinematic.bossName || 'Boss'} size={96} src={activeCinematic.bossIconSrc} />
        </div>}
        <div className="system-eyebrow" style={{ color: accent }}>
          <DecryptedText
            text={
              isRankUp
                ? '[SOUL SOCIETY] ZANPAKUTO RELEASE UNLOCKED'
                : isBoss
                ? '[SYSTEM] INSTANCE BOSS VANQUISHED'
                : '[SOUL SOCIETY] TRAINING AWAKENED'
            }
          />
        </div>

        <h2
          className="system-title"
          style={{ fontSize: '2rem', margin: '10px 0 8px', color: 'var(--text-primary)' }}
        >
          <DecryptedText
            text={
              isRankUp
                ? activeCinematic.rank?.name || ''
                : isBoss
                ? activeCinematic.bossName || ''
                : 'Soul Society Initialized'
            }
          />
        </h2>

        <p style={{ color: 'var(--text-secondary)', marginBottom: '22px' }}>
          {isRankUp
            ? `Title Earned: ${activeCinematic.rank?.title}. Avatar Evolution Stage ${activeCinematic.rank?.evolutionStage} unlocked.`
            : isBoss
            ? activeCinematic.summary
            : 'Your private progression universe is online.'}
        </p>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
          <ShimmerButton onClick={dismiss}>
            Continue
          </ShimmerButton>
          <button type="button" className="sys-btn sys-btn--ghost" onClick={dismiss}>
            <SkipForward size={15} />
            Skip
          </button>
        </div>
      </motion.div>
    </div>
  );
}
