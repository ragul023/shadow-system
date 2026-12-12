import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { SkipForward } from 'lucide-react';
import { useHunter } from '../context/HunterContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import {
  AuroraSystemBackdrop,
  DecryptedText,
  PlaymakerCursor,
  ShimmerButton,
} from '../components/fx/index.js';

export function OpeningPage() {
  const { hunterData, assetUrls, refreshHunter } = useHunter();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const wordmarkRef = useRef(null);

  useEffect(() => {
    refreshHunter();
  }, [refreshHunter]);

  useEffect(() => {
    if (!settings.cinematics_enabled) {
      navigate('/', { replace: true });
      return;
    }
    if (!settings.reduced_motion && !settings.low_performance_mode && wordmarkRef.current) {
      gsap.fromTo(
        wordmarkRef.current,
        { opacity: 0, y: 28 },
        { opacity: 1, y: 0, duration: 1.0, ease: 'power3.out' }
      );
    }
    const t1 = setTimeout(() => setStep(1), 750);
    const t2 = setTimeout(() => setStep(2), 1600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [
    settings.cinematics_enabled,
    settings.low_performance_mode,
    settings.reduced_motion,
    navigate,
  ]);

  const hunter = hunterData?.hunter;

  return (
    <div
      style={{
        minHeight: '100vh',
        position: 'relative',
        background: 'var(--bg-primary)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px var(--pm-gutter)',
        textAlign: 'center',
      }}
    >
      <AuroraSystemBackdrop />
      {assetUrls?.auth_backdrop && (
        <img
          src={assetUrls.auth_backdrop}
          alt=""
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.22,
            pointerEvents: 'none',
            zIndex: 1,
          }}
        />
      )}
      <PlaymakerCursor />

      <div ref={wordmarkRef} style={{ position: 'relative', zIndex: 2, maxWidth: '820px', width: '100%' }}>
        <div className="system-eyebrow" style={{ marginBottom: '20px' }}>
          <DecryptedText
            text={
              step === 0
                ? 'D5K-SYS-01 // INITIALIZING'
                : step === 1
                ? 'SPIRITUAL PRESSURE SIGNATURE VERIFIED'
                : `PLAYER READY — ${hunter?.rank_name || 'Unseated Soul Reaper'}`
            }
          />
        </div>

        <div className="pm-wordmark-xl" style={{ fontSize: 'clamp(4rem, 13vw, 9.5rem)' }}>
          BANKAI
        </div>
        <div
          className="pm-script-accent"
          style={{ fontSize: 'clamp(2.5rem, 6.5vw, 4.8rem)', marginTop: '-16px' }}
        >
          {hunter?.hunter_name || 'Soul Reaper'}
        </div>

        <div
          style={{
            marginTop: '18px',
            marginBottom: '34px',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
            letterSpacing: '0.12em',
          }}
        >
          LEVEL {hunter?.level || 1} — OVERALL POWER {Number(hunter?.overall_power || 100).toLocaleString()}
        </div>

        <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <ShimmerButton onClick={() => navigate('/', { replace: true })}>
            Enter Command Studio
          </ShimmerButton>
          <button
            type="button"
            className="pm-pill-btn"
            onClick={() => navigate('/', { replace: true })}
          >
            <SkipForward size={15} /> Skip
          </button>
        </div>
      </div>
    </div>
  );
}
