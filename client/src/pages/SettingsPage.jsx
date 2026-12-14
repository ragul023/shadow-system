import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, Download, Image as ImageIcon, RefreshCw, Settings, Upload, Volume2 } from 'lucide-react';
import { useHunter } from '../context/HunterContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { useSync } from '../context/SyncContext.jsx';
import { soundEngine } from '../audio/soundEngine.js';
import { BGM_TRACKS } from '../audio/bgmTracks.js';
import { DEFAULT_PROFILE_ICON, notifyProfileIconChanged, progressionRewardAssets } from '../config/progressionRewards.js';
import { api } from '../services/apiClient.js';
import { disableBrowserPush, enableBrowserPush, sendBrowserPushTest } from '../services/browserPush.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';

export function SettingsPage() {
  const { settings, updateSettings, loadSettings } = useSettings();
  const { refreshHunter, pushToast } = useHunter();
  const { online, pendingCount, triggerSync } = useSync();
  const [profile, setProfile] = useState({
    display_name: '',
    timezone: 'Asia/Kolkata',
    daily_available_minutes: 120,
  });
  const [audioStatus, setAudioStatus] = useState('');
  const [profileStatus, setProfileStatus] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [claimedBadgeRanks, setClaimedBadgeRanks] = useState([]);
  const [activeBadgeRankCode, setActiveBadgeRankCode] = useState('');
  const [pushConfig, setPushConfig] = useState({ configured: false, subscriptionCount: 0 });
  const [pushStatus, setPushStatus] = useState('');
  const [pushBusy, setPushBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState('');
  const backupInputRef = useRef(null);

  useEffect(() => {
    api.get('/profile').then((p) => p && setProfile(p)).catch(() => {});
    api.get('/ranks').then((data) => {
      const ranksByCode = new Map((data.ranks || []).map((rank) => [rank.code, rank]));
      const claimedRanks = (data.claims || [])
        .map((claim) => ranksByCode.get(claim.rank_code))
        .filter(Boolean);
      setClaimedBadgeRanks(claimedRanks);
      setActiveBadgeRankCode(data.activeBadgeRankCode || '');
    }).catch(() => {});
  }, []);

  useEffect(() => {
    api.get('/notifications/push-config').then(setPushConfig).catch(() => {});
  }, []);

  const toggleBrowserPush = async () => {
    setPushBusy(true);
    setPushStatus('');
    try {
      if (settings.notifications_browser) {
        await disableBrowserPush();
        setPushStatus('Browser notifications disabled for this device.');
      } else {
        const result = await enableBrowserPush();
        setPushStatus(`Push enabled on this device (${result.permission} permission).`);
      }
      await loadSettings();
      setPushConfig(await api.get('/notifications/push-config'));
    } catch (error) {
      setPushStatus(error.message || 'Could not update browser notifications.');
    } finally {
      setPushBusy(false);
    }
  };

  const testPush = async () => {
    setPushBusy(true);
    try {
      const result = await sendBrowserPushTest();
      setPushStatus(result.sent ? 'Test notification sent to this device.' : 'No notification was sent. Check VAPID setup and browser subscription.');
    } catch (error) {
      setPushStatus(error.message || 'Could not send test notification.');
    } finally {
      setPushBusy(false);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileStatus('');
    setProfileError('');
    try {
      const saved = await api.patch('/profile', {
        displayName: profile.display_name.trim(),
        dailyAvailableMinutes: Number(profile.daily_available_minutes),
      });
      setProfile((prev) => ({ ...prev, ...saved }));
      await refreshHunter();
      setProfileStatus('Profile saved. Timezone is fixed to IST.');
      pushToast({ tone: 'blue', title: 'Profile Saved', message: 'Profile settings updated.' });
    } catch (err) {
      setProfileError(err.message || 'Could not save profile settings.');
    } finally {
      setProfileSaving(false);
    }
  };

  const chooseProfileBadge = async (rankCode) => {
    if (!rankCode) return;
    try {
      await api.post(`/ranks/${rankCode}/equip`);
      setActiveBadgeRankCode(rankCode);
      notifyProfileIconChanged(rankCode);
      pushToast({ tone: 'blue', title: 'Profile Icon Updated', message: 'Your claimed progression icon is now active.' });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Could Not Update Icon', message: err.message });
    }
  };

  const testAudio = async () => {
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

  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setBackupStatus('That backup is larger than 20 MB. Choose a smaller Soul Society export.');
      return;
    }
    setBackupBusy(true);
    setBackupStatus('');
    try {
      const parsed = JSON.parse(await file.text());
      const bundle = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!bundle || typeof bundle !== 'object' || !bundle.version) throw new Error('This file is not a supported Soul Society JSON backup.');
      const shouldImport = window.confirm(
        'Merge this backup into your account? Missing task definitions and safe preferences will be restored. Existing entries stay as they are. Rank, XP, gold, claims, inventory, achievements, and activity rewards will not be changed.'
      );
      if (!shouldImport) return;
      const importKeys = [
        'version','profile','settings','categories','worldRegions','goals','goalMilestones',
        'campaigns','campaignChapters','campaignMissions','projects','quests','questRecurrences','habits','reminders','dungeonTasks','dungeonPathImages',
      ];
      const safeBundle = Object.fromEntries(importKeys.filter((key) => bundle[key] !== undefined).map((key) => [key, bundle[key]]));
      const result = await api.post('/backup/import.json', safeBundle);
      await Promise.all([refreshHunter(), loadSettings()]);
      const imported = Object.values(result.imported || {}).reduce((total, count) => total + Number(count || 0), 0);
      setBackupStatus(`Backup merged. ${imported} missing record(s) restored; progression and rewards were preserved.`);
      pushToast({ tone: 'blue', title: 'Backup Imported', message: `${imported} missing record(s) restored safely.` });
    } catch (error) {
      setBackupStatus(error.message || 'Could not import that backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="settings-page" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <HoloPanel variant="glow">
        <div className="system-eyebrow">System Configuration</div>
        <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Settings size={20} color="var(--holo-blue)" /> System Settings, Performance &amp; Backups
        </h1>
      </HoloPanel>

      <div className="grid-2 settings-grid">
        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            {settings.notifications_browser ? <BellRing size={18} color="var(--holo-blue)" /> : <Bell size={18} />} Browser Push &amp; Timed Alerts
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '.82rem', lineHeight: 1.55, margin: '0 0 12px' }}>
            Receive deadline reminders for quests, goals, milestones, campaign operations, Hollow Incursions, custom reminders, new system alerts, and streaks at risk. Push requires HTTPS, browser permission, and server VAPID keys.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="sys-btn sys-btn--primary" onClick={toggleBrowserPush} disabled={pushBusy || (!settings.notifications_browser && !pushConfig.configured)}>
              {settings.notifications_browser ? 'Disable Push on This Device' : 'Enable Browser Push'}
            </button>
            <button type="button" className="sys-btn" onClick={testPush} disabled={pushBusy || !settings.notifications_browser}>Send Test</button>
          </div>
          <p role="status" style={{ margin: '8px 0 0', fontSize: '.78rem', color: 'var(--text-secondary)' }}>
            {pushStatus || (pushConfig.configured ? `${pushConfig.subscriptionCount} device subscription(s) registered.` : 'Server setup required: generate VAPID keys and set them in the API environment.')}
          </p>
          <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: 14, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '.84rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={Boolean(settings.notifications_in_app)} onChange={(e) => updateSettings({ notifications_in_app: e.target.checked })} /> In-app alerts and notification feed
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '.84rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={Boolean(settings.notifications_streak)} onChange={(e) => updateSettings({ notifications_streak: e.target.checked })} /> Warn me when my streak is at risk
            </label>
            <label style={{ fontSize: '.8rem', color: 'var(--text-secondary)' }}>
              Streak warning time (IST)
              <input className="sys-input" type="time" value={settings.streak_reminder_time || '21:00'} onChange={(e) => updateSettings({ streak_reminder_time: e.target.value })} />
            </label>
          </div>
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
                maxLength={80}
                value={profile.display_name || ''}
                onChange={(e) => setProfile({ ...profile, display_name: e.target.value })}
              />
            </label>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Timezone
              <select
                className="sys-select"
                value="Asia/Kolkata"
                disabled
              >
                <option value="Asia/Kolkata">India Standard Time (IST)</option>
              </select>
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
            {profileError && <p role="alert" style={{ color: '#b00020', margin: 0 }}>{profileError}</p>}
            {profileStatus && <p role="status" style={{ color: 'var(--holo-blue)', margin: 0 }}>{profileStatus}</p>}
            <button type="submit" className="sys-btn sys-btn--primary" disabled={profileSaving}>
              {profileSaving ? 'Saving…' : 'Save Profile'}
            </button>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Profile Icon from Claimed Progression
              <select
                className="sys-select"
                value={activeBadgeRankCode}
                onChange={(e) => chooseProfileBadge(e.target.value)}
                disabled={claimedBadgeRanks.length === 0}
              >
                <option value="" disabled>
                  {claimedBadgeRanks.length ? 'Choose a claimed form' : 'Claim a form to unlock its icon'}
                </option>
                {claimedBadgeRanks.map((rank) => (
                  <option key={rank.code} value={rank.code}>{rank.name} — {rank.title}</option>
                ))}
              </select>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <img src={progressionRewardAssets(activeBadgeRankCode).icon || DEFAULT_PROFILE_ICON} alt="Current Soul Reaper profile icon" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover' }} />
                {activeBadgeRankCode ? 'Current progression profile icon' : 'Soul Society default profile icon'}
              </div>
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
            Bleach BGM &amp; Sound Effects
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              ['audio_enabled', 'Enable Sound Engine'],
              ['autoplay_audio', 'Play BGM continuously and advance to the next track'],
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
              BGM Track
              <select
                className="sys-select"
                value={settings.bgm_track || BGM_TRACKS[0].id}
                onChange={(e) => updateSettings({ bgm_track: e.target.value })}
              >
                {BGM_TRACKS.map((track) => (
                  <option key={track.id} value={track.id}>{track.label}</option>
                ))}
              </select>
              <span style={{ display: 'block', marginTop: '4px', fontSize: '0.75rem' }}>
                Changing the selection switches to that track; the playlist then continues through the remaining tracks.
              </span>
            </label>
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
              <Volume2 size={15} /> Test Sound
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
            <button type="button" className="sys-btn" onClick={() => backupInputRef.current?.click()} disabled={backupBusy}>
              <Upload size={15} /> {backupBusy ? 'Importing…' : 'Import JSON Backup'}
            </button>
            <input ref={backupInputRef} type="file" accept="application/json,.json" onChange={importBackup} hidden />
          </div>
          <p style={{ margin: '10px 0 0', fontSize: '.76rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
            Import merges missing tasks and preferences. It never changes your account, rank, XP, gold, reward history, claims, inventory, or achievements.
          </p>
          {backupStatus && <p role="status" style={{ margin: '8px 0 0', fontSize: '.8rem', color: 'var(--text-secondary)' }}>{backupStatus}</p>}
        </HoloPanel>
      </div>
    </div>
  );
}
