import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSync } from '../context/SyncContext.jsx';
import {
  AuroraSystemBackdrop,
  DecryptedText,
  PlaymakerCursor,
  ShimmerButton,
  SpotlightCard,
} from '../components/fx/index.js';

export function AuthPage() {
  const { login } = useAuth();
  const { online } = useSync();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login({ email, password });
      navigate('/opening');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px var(--pm-gutter)',
        position: 'relative',
        background: 'var(--bg-primary)',
      }}
    >
      <AuroraSystemBackdrop />
      <PlaymakerCursor />

      <div
        className="system-brand"
        style={{
          position: 'fixed',
          top: '28px',
          left: 'var(--pm-nav-gutter)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          fontWeight: 600,
          fontSize: '1rem',
          zIndex: 3,
        }}
      >
        <img className="system-brand-mark" src="/icon-192.webp" alt="" />
        <span>Soul Society</span>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        style={{ width: '100%', maxWidth: '520px', position: 'relative', zIndex: 2 }}
      >
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <div className="pm-wordmark-xl" style={{ fontSize: 'clamp(3.6rem, 11vw, 6.2rem)' }}>
            SOUL
          </div>
          <div
            className="pm-script-accent"
            style={{ fontSize: 'clamp(2.4rem, 6vw, 3.8rem)', marginTop: '-12px' }}
          >
            SOCIETY
          </div>
          <div className="system-eyebrow" style={{ marginTop: '12px' }}>
            <DecryptedText text="SOUL REAPER TRAINING - SOUL SOCIETY ACCESS" />
          </div>
        </div>

        <SpotlightCard variant="glow" style={{ padding: '28px' }}>
          <h2 className="system-title" style={{ margin: '0 0 18px', fontSize: '1.15rem' }}>
            <KeyRound size={17} /> Sign In
          </h2>

          {!online && (
            <p role="status" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '0 0 16px' }}>
              You are offline. Sign in once while online to enable offline access on this device.
            </p>
          )}

          {error && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                border: '1px solid rgba(255, 91, 110, 0.5)',
                color: '#ff98a5',
                fontSize: '0.82rem',
                marginBottom: '16px',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <input
              className="sys-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Soul Reaper Email"
              required
            />

            <input
              className="sys-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 12 characters)"
              minLength={12}
              maxLength={128}
              required
            />

            <ShimmerButton type="submit" disabled={busy} style={{ marginTop: '4px', width: '100%' }}>
              {busy ? 'Synchronizing...' : 'Enter Soul Society'}
            </ShimmerButton>
          </form>
        </SpotlightCard>
      </motion.div>
    </div>
  );
}
