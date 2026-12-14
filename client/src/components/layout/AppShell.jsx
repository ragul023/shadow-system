import React, { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  User,
  ScrollText,
  Flame,
  Globe,
  Bell,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Volume2,
  VolumeX,
  Bot,
  Coins,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useHunter } from '../../context/HunterContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { useSync } from '../../context/SyncContext.jsx';
import { api } from '../../services/apiClient.js';
import { DEFAULT_PROFILE_ICON, progressionIconFor } from '../../config/progressionRewards.js';
import { ToastStack } from '../common/ToastStack.jsx';
import { AchievementUnlockLayer } from '../achievements/AchievementUnlockLayer.jsx';
import {
  AnimatedNumber,
  AuroraSystemBackdrop,
  ClickSparkLayer,
  PlaymakerCursor,
} from '../fx/index.js';

const CinematicsOverlay = lazy(() => import('../cinematics/CinematicsOverlay.jsx').then((module) => ({ default: module.CinematicsOverlay })));

const NAV_ITEMS = [
  { to: '/', num: '01', label: 'Headquarters' },
  { to: '/quests', num: '02', label: 'Quest Board' },
  { to: '/campaigns', num: '03', label: 'Campaigns' },
  { to: '/dungeons', num: '04', label: 'Hollow Incursions' },
  { to: '/world', num: '05', label: 'Soul Realms' },
  { to: '/inventory', num: '06', label: 'Zanpakuto' },
  { to: '/store', num: '07', label: 'Soul Society Store' },
  { to: '/japanese', num: '08', label: 'Japanese Scroll' },
  { to: '/profile', num: '09', label: 'Soul Reaper Profile' },
  { to: '/gallery', num: '10', label: 'Gallery' },
  { to: '/analytics', num: '11', label: 'Analytics' },
  { to: '/mentor', num: '12', label: 'AI Mentor' },
  { to: '/assets', num: '13', label: 'Design Assets' },
  { to: '/settings', num: '14', label: 'Settings' },
  { to: '/reminders', num: '15', label: 'Reminders & Alarms' },
];

const MOBILE_TABS = [
  { to: '/', label: 'HQ', icon: LayoutDashboard },
  { to: '/quests', label: 'Quests', icon: ScrollText },
  { to: '/dungeons', label: 'Hollows', icon: Flame },
  { to: '/world', label: 'Realms', icon: Globe },
  { to: '/profile', label: 'Reaper', icon: User },
];

const DISPATCH_ICONS = [
  '/notification-icons/ichigo.webp',
  '/notification-icons/rukia.webp',
  '/notification-icons/aizen.webp',
  '/notification-icons/yhwach.webp',
  '/notification-icons/hollow-ichigo.webp',
];

function dispatchIconFor(notification) {
  if (notification.metadata?.rankIcon) return notification.metadata.rankIcon;
  const key = String(notification.id || notification.title || 'dispatch');
  const hash = [...key].reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 7);
  return DISPATCH_ICONS[hash % DISPATCH_ICONS.length];
}

export function AppShell() {
  const { logout, offlineMode } = useAuth();
  const { hunterData, notifications, unreadCount, refreshHunter } = useHunter();
  const { settings, updateSettings } = useSettings();
  const { online, pendingCount, syncing, triggerSync } = useSync();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileIcon, setProfileIcon] = useState(DEFAULT_PROFILE_ICON);
  const navigate = useNavigate();
  const location = useLocation();

  const hunter = hunterData?.hunter;
  const motionDisabled = settings.reduced_motion || settings.low_performance_mode;
  const isOffline = !online || offlineMode;

  useEffect(() => {
    setMenuOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let mounted = true;
    const loadProfileIcon = async () => {
      try {
        const data = await api.get('/ranks');
        if (mounted) setProfileIcon(progressionIconFor(data.activeBadgeRankCode));
      } catch {
        // Keep the Soul Society icon as the offline/default avatar.
      }
    };
    const onProfileIconChanged = (event) => {
      setProfileIcon(progressionIconFor(event.detail));
      loadProfileIcon();
    };
    loadProfileIcon();
    window.addEventListener('profile-badge-updated', onProfileIconChanged);
    return () => {
      mounted = false;
      window.removeEventListener('profile-badge-updated', onProfileIconChanged);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const markAllRead = async () => {
    await api.post('/notifications/read-all', {});
    await refreshHunter();
  };

  const clearAllNotifications = async () => {
    await api.delete('/notifications/clear-all');
    const registration = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
    registration?.active?.postMessage({ type: 'CLEAR_NOTIFICATIONS' });
    await refreshHunter();
  };

  return (
    <ClickSparkLayer>
      <AuroraSystemBackdrop />
      <PlaymakerCursor />

      <div className="app-shell">
        <header className={`pm-topbar ${menuOpen ? 'pm-topbar--menu-open' : ''}`}>
          <NavLink
            to="/"
            className="system-brand"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              fontWeight: 600,
              fontSize: '1.05rem',
              letterSpacing: '-0.02em',
              whiteSpace: 'nowrap',
            }}
          >
            <img className="system-brand-mark" src="/icon-192.webp" alt="" />
            <span>Soul Society</span>
          </NavLink>

          <div className="pm-topbar-col pm-topbar-col--hide-mobile">
            <div>
              {hunter ? `${hunter.hunter_name} • ${hunter.rank_name}` : 'Entering Soul Society'}
            </div>
            <div style={{ opacity: 0.72, fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
              Lv.{hunter?.level || 1} — Power <AnimatedNumber value={hunter?.overall_power || 100} />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="pm-gold-indicator" aria-label={`${Number(hunter?.gold || 0).toLocaleString()} Gold`} title="Current Gold">
              <Coins size={15} aria-hidden="true" />
              <span>{Number(hunter?.gold || 0).toLocaleString()}</span>
              <span className="pm-gold-indicator__label">Gold</span>
            </div>
            <button
              type="button"
              onClick={triggerSync}
              style={{
                background: 'transparent',
                border: '1px solid currentColor',
                borderRadius: '999px',
                padding: '5px 11px',
                fontSize: '0.72rem',
                fontFamily: 'var(--font-mono)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                color: 'inherit',
                opacity: 0.85,
              }}
              title="Offline Sync Status"
            >
              {isOffline ? <WifiOff size={12} /> : <Wifi size={12} />}
              <span className="pm-topbar-col--hide-mobile">
                {syncing ? 'Syncing' : isOffline ? `Offline (${pendingCount})` : pendingCount > 0 ? `Sync (${pendingCount})` : 'Synced'}
              </span>
              {pendingCount > 0 && <RefreshCw size={11} />}
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Soul Society Dispatches"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'inherit',
                  cursor: 'pointer',
                  padding: '6px',
                  position: 'relative',
                }}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      background: 'var(--holo-blue)',
                      color: 'var(--pm-ink)',
                      borderRadius: '999px',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '1px 5px',
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className="holo-panel holo-panel--glow"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: '44px',
                    width: 'min(360px, 90vw)',
                    maxHeight: '420px',
                    overflowY: 'auto',
                    padding: '16px',
                    zIndex: 'var(--z-modal)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '12px',
                    }}
                  >
                    <span className="system-eyebrow">Squad Dispatches</span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="sys-btn sys-btn--ghost"
                        style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                        onClick={markAllRead}
                      >
                        Mark read
                      </button>
                      <button
                        type="button"
                        className="sys-btn sys-btn--ghost"
                        style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                        onClick={clearAllNotifications}
                        disabled={notifications.length === 0}
                      >
                        Clear all
                      </button>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      No alerts yet.
                    </div>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        className={`dispatch-card ${n.is_read ? 'dispatch-card--read' : ''}`}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                          <span className="dispatch-card__icon-frame">
                            <img
                              src={dispatchIconFor(n)}
                              alt="Bleach character notification icon"
                              loading="lazy"
                              onError={(event) => { event.currentTarget.src = '/notification-icons/ichigo.webp'; }}
                            />
                          </span>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>{n.title}</div>
                            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                              {n.message}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            className={`pm-burger ${menuOpen ? 'pm-burger--open' : ''}`}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            <span />
            <span />
            <span />
          </button>
        </header>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              className="pm-menu-overlay"
              initial={motionDisabled ? { opacity: 1 } : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={motionDisabled ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <button type="button" className="pm-menu-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation menu">
                <X size={18} /> <span>Close</span>
              </button>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <img
                    src={profileIcon}
                    alt="Current Soul Reaper profile icon"
                    onError={() => setProfileIcon(DEFAULT_PROFILE_ICON)}
                    style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--pm-yellow)', flexShrink: 0 }}
                  />
                  <div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', textTransform: 'uppercase', opacity: 0.72 }}>
                      Soul Reaper Training
                    </div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                      {hunter?.hunter_name || 'Soul Reaper'}
                    </div>
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', fontSize: '0.9rem', lineHeight: 1.7 }}>
                  <div><strong>Release:</strong> {hunter?.rank_name || 'Unseated Soul Reaper'} ({hunter?.active_title})</div>
                  <div><strong>Level:</strong> {hunter?.level || 1} • <strong>Power:</strong> {Number(hunter?.overall_power || 100).toLocaleString()}</div>
                  <div><strong>Gold:</strong> {Number(hunter?.gold || 0).toLocaleString()} • <strong>Streak:</strong> {hunter?.current_streak || 0} days</div>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => updateSettings({ audio_enabled: !settings.audio_enabled })}
                    style={{
                      background: 'var(--bg-shadow-black)',
                      color: 'var(--holo-blue)',
                      border: 'none',
                      borderRadius: '999px',
                      padding: '9px 16px',
                      fontSize: '0.82rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      cursor: 'pointer',
                    }}
                  >
                    {settings.audio_enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                    {settings.audio_enabled ? 'Audio Enabled' : 'Audio Muted'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      navigate('/auth');
                    }}
                    style={{
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '999px',
                      padding: '9px 16px',
                      fontSize: '0.82rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      cursor: 'pointer',
                    }}
                  >
                    <LogOut size={14} /> Sign Out
                  </button>
                </div>
              </div>

              <nav aria-label="Primary Studio Navigation" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {NAV_ITEMS.map((item) => {
                  const active = location.pathname === item.to;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMenuOpen(false)}
                      className="pm-menu-link"
                      style={{ opacity: active ? 1 : 0.78 }}
                    >
                      <span className="pm-menu-num">{item.num}</span>
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>

        <aside className="pm-right-rail" aria-hidden="true">
          <span className="pm-right-rail-item">{hunter?.rank_name || 'Unseated Soul Reaper'}</span>
          <span className="pm-right-rail-item">{hunter?.current_streak || 0}D Streak</span>
          <span className="pm-right-rail-item">{Number(hunter?.gold || 0).toLocaleString()} Gold</span>
        </aside>

        <div className="pm-left-scroll-cue" aria-hidden="true">
          ↓
        </div>

        <button
          type="button"
          className="pm-floating-orb"
          onClick={() => navigate('/mentor')}
          title="Open Soul Reaper Mentor"
          aria-label="Open Soul Reaper Mentor"
        >
          <Bot size={22} />
        </button>

        {/* Main Content */}
        <main className="app-content">
          <motion.div
            key={location.pathname}
            initial={motionDisabled ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>

        {/* Mobile Bottom Nav */}
        <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = location.pathname === tab.to;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.to === '/'}
                style={{
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '0.68rem',
                  padding: '6px 12px',
                  color: active ? 'var(--holo-blue)' : 'var(--text-secondary)',
                }}
              >
                {active && !motionDisabled && (
                  <motion.span
                    layoutId="mobile-tab-pill"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(225, 6, 0, 0.08)',
                      border: '1px solid rgba(225, 6, 0, 0.42)',
                      zIndex: -1,
                    }}
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  />
                )}
                <Icon size={18} />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <ToastStack />
        <Suspense fallback={null}><CinematicsOverlay /></Suspense>
        <AchievementUnlockLayer />
      </div>
    </ClickSparkLayer>
  );
}
