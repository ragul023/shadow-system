import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Image as ImageIcon, KeyRound, RefreshCw, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useHunter } from '../context/HunterContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useSync } from '../context/SyncContext.jsx';
import { soundEngine } from '../audio/soundEngine.js';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';

export function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const { user } = useAuth();
  const { refreshHunter, pushToast } = useHunter();
  const { online, pendingCount, triggerSync } = useSync();
  const [profile, setProfile] = useState({
    display_name: '',
    timezone: 'UTC',
    daily_available_minutes: 120,
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    password: '',
    confirmPassword: '',
  });
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [audioStatus, setAudioStatus] = useState('');

  useEffect(() => {
    api.get('/profile').then((p) => p && setProfile(p)).catch(() => {});
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    await api.patch('/profile', {
      displayName: profile.display_name,
      timezone: profile.timezone,
      dailyAvailableMinutes: Number(profile.daily_available_minutes),
    });
    await refreshHunter();
    pushToast({ tone: 'blue', title: 'Profile Saved', message: 'Daily mission capacity updated.' });
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPasswordNotice('');
    setPasswordError('');
    if (passwordForm.password !== passwordForm.confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    try {
      await api.post('/auth/password', {
        ...(user?.has_password ? { currentPassword: passwordForm.currentPassword } : {}),
        password: passwordForm.password,
      });
      setPasswordForm({ currentPassword: '', password: '', confirmPassword: '' });
      setPasswordNotice('Password updated.');
    } catch (err) {
      setPasswordError(err.message || 'Password update failed.');
    }
  };

  const testAudio = async () => {
    setAudioStatus('');
    if (!settings.audio_enabled || Number(settings.master_volume) <= 0 || Number(settings.sfx_volume) <= 0) {
      setAudioStatus('Enable sound and raise the master and SFX volumes before testing.');
      return;
    }
    const ready = await soundEngine.unlock();
    if (!ready) {
      setAudioStatus('Audio is unavailable or blocked by this browser.');
      return;
    }
    soundEngine.playSfx('system_ping');
    setAudioStatus('Test sound played.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <HoloPanel variant="glow">
        <div className="system-eyebrow">System Configuration</div>
        <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Settings size={20} color="var(--holo-blue)" /> System Settings, Performance &amp; Backups
        </h1>
      </HoloPanel>

      <div className="grid-2">
        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>
            <KeyRound size={17} /> Account Password
          </h2>
          <form onSubmit={savePassword} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {user?.has_password && (
              <input
                className="sys-input"
                type="password"
                autoComplete="current-password"
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                placeholder="Current password"
                required
              />
            )}
            <input
              className="sys-input"
              type="password"
              autoComplete="new-password"
              value={passwordForm.password}
              onChange={(e) => setPasswordForm({ ...passwordForm, password: e.target.value })}
              placeholder="New password (at least 12 characters)"
              minLength={12}
              maxLength={128}
              required
            />
            <input
              className="sys-input"
              type="password"
              autoComplete="new-password"
              value={passwordForm.confirmPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
              placeholder="Confirm new password"
              minLength={12}
              maxLength={128}
              required
            />
            {passwordNotice && <p role="status" style={{ color: 'var(--holo-blue)', margin: 0 }}>{passwordNotice}</p>}
            {passwordError && <p role="alert" style={{ color: '#ff98a6', margin: 0 }}>{passwordError}</p>}
            <button type="submit" className="sys-btn sys-btn--primary">Update Password</button>
          </form>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>
            Soul Reaper Profile &amp; Daily Capacity
          </h2>
          <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Display Name
              <input
                className="sys-input"
                value={profile.display_name || ''}
                onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
              />
            </label>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Timezone
              <input
                className="sys-input"
                value={profile.timezone || 'UTC'}
                onChange={(e) => setProfile({ ...profile, timezone: e.target.value })}
              />
            </label>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Available Daily Minutes ({profile.daily_available_minutes}m)
              <input
                className="sys-input"
                type="number"
                min={15}
                max={960}
                value={profile.daily_available_minutes || 120}
                onChange={(e) => setProfile({ ...profile, daily_available_minutes: e.target.value })}
              />
            </label>
            <button type="submit" className="sys-btn sys-btn--primary">Save Profile</button>
          </form>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>
            Visuals, Motion &amp; Cinematics
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Visual Effects Intensity
              <select
                className="sys-select"
                value={settings.graphics_quality}
                onChange={(e) => updateSettings({ graphics_quality: e.target.value })}
              >
                <option value="low">Low (Minimal Effects, Best Battery)</option>
                <option value="medium">Medium (Balanced Studio Motion)</option>
                <option value="ultra">Ultra (Full Orbs, Reveals &amp; Particles)</option>
              </select>
            </label>
            {[
              ['low_performance_mode', 'Low-Performance Device Mode'],
              ['cinematics_enabled', 'Enable Opening & Rank-Up Cinematics'],
              ['reduced_motion', 'Reduced Motion Accessibility'],
            ].map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.86rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={(e) => updateSettings({ [key]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>
            Adaptive Sound Engine
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              ['audio_enabled', 'Enable Sound Engine'],
              ['autoplay_audio', 'Enable Scene Ambient Audio'],
              ['reduced_audio', 'Reduced-Audio Mode'],
            ].map(([key, label]) => (
              <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.86rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(settings[key])}
                  onChange={(e) => updateSettings({ [key]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Master Volume ({Math.round(Number(settings.master_volume) * 100)}%)
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.master_volume}
                onChange={(e) => updateSettings({ master_volume: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </label>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              SFX Volume ({Math.round(Number(settings.sfx_volume) * 100)}%)
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.sfx_volume}
                onChange={(e) => updateSettings({ sfx_volume: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </label>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Music Volume ({Math.round(Number(settings.music_volume) * 100)}%)
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.music_volume}
                onChange={(e) => updateSettings({ music_volume: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </label>
            <button type="button" className="sys-btn sys-btn--primary" onClick={testAudio}>
              Test Sound
            </button>
            {audioStatus && <p role="status" style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{audioStatus}</p>}
          </div>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem' }}>
            Offline Sync &amp; Data Ownership
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Network: <strong>{online ? 'Online' : 'Offline'}</strong> • Pending Offline Operations:{' '}
            <strong>{pendingCount}</strong>
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link to="/assets" className="sys-btn sys-btn--gold">
              <ImageIcon size={15} /> Open Design Asset Studio
            </Link>
            <button type="button" className="sys-btn" onClick={triggerSync}>
              <RefreshCw size={15} /> Sync Now
            </button>
            <a href="/api/backup/export.json" className="sys-btn sys-btn--primary" download>
              <Download size={15} /> Export Full JSON
            </a>
            <a href="/api/backup/export.csv" className="sys-btn" download>
              <Download size={15} /> Export Quests CSV
            </a>
          </div>
        </HoloPanel>
      </div>
    </div>
  );
}
