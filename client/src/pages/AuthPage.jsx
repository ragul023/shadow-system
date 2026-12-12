import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { KeyRound, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  AuroraSystemBackdrop,
  DecryptedText,
  PlaymakerCursor,
  ShimmerButton,
  SpotlightCard,
} from '../components/fx/index.js';

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('Sung Jin-Woo');
  const [setupToken, setSetupToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await register({
          email,
          password,
          displayName,
          ...(setupToken ? { setupToken } : {}),
        });
      }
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
        <img className="system-brand-mark" src="/icon.png" alt="" />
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
          <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
            <button
              type="button"
              className={`sys-btn ${mode === 'login' ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              <KeyRound size={15} /> Sign In
            </button>
            <button
              type="button"
              className={`sys-btn ${mode === 'register' ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              <UserPlus size={15} /> Awaken Account
            </button>
          </div>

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
            {mode === 'register' && (
              <input
                className="sys-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Soul Reaper Name"
                minLength={2}
                maxLength={60}
                required
              />
            )}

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
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 12 characters)"
              minLength={12}
              maxLength={128}
              required
            />

            {mode === 'register' && (
              <input
                className="sys-input"
                type="password"
                autoComplete="off"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                placeholder="Owner setup key (required for initial/private account)"
                maxLength={256}
              />
            )}

            <ShimmerButton type="submit" disabled={busy} style={{ marginTop: '4px', width: '100%' }}>
              {busy
                ? 'Synchronizing...'
                : mode === 'login'
                ? 'Enter Soul Society'
                : 'Join the Soul Reapers'}
            </ShimmerButton>
          </form>
        </SpotlightCard>
      </motion.div>
    </div>
  );
}
