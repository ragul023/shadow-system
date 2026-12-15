import React, { useEffect, useRef, useState } from 'react';
import { Plus, Edit3, Award, History, Shield, Image as ImageIcon, Check } from 'lucide-react';
import { STAT_META } from '../config/constants.js';
import { bleachRank } from '../config/bleachTheme.js';
import { useHunter } from '../context/HunterContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { api } from '../services/apiClient.js';
import { progressionSoundFor } from '../audio/progressionSounds.js';
import { soundEngine } from '../audio/soundEngine.js';
import { DEFAULT_PROFILE_ICON, notifyProfileIconChanged, progressionDialogue, progressionRewardAssets } from '../config/progressionRewards.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { StatRadarChart } from '../components/hunter/StatRadarChart.jsx';
import { NextFormPreview } from '../components/hunter/NextFormPreview.jsx';
import { ZanpakutoReveal } from '../components/inventory/ZanpakutoReveal.jsx';
import {
  AnimatedNumber,
  DecryptedText,
  ScrollReveal,
  SpotlightCard,
} from '../components/fx/index.js';

export function ProfilePage() {
  const { hunterData, refreshHunter, pushToast } = useHunter();
  const { settings } = useSettings();
  const [ranksData, setRanksData] = useState({ ranks: [] });
  const [statHistory, setStatHistory] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [correctModal, setCorrectModal] = useState(null);
  const [correctVal, setCorrectVal] = useState('');
  const [correctReason, setCorrectReason] = useState('');
  const [selectedReward, setSelectedReward] = useState(null);
  const [progressionItemReveal, setProgressionItemReveal] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const progressionAudioRef = useRef(null);
  const releaseProgressionBgmRef = useRef(null);

  const loadExtras = async () => {
    try {
      const [r, s, a] = await Promise.all([
        api.get('/ranks'),
        api.get('/stats'),
        api.get('/achievements'),
      ]);
      setRanksData({ ...r, ranks: (r.ranks || []).map((rank) => ({ ...rank, ...bleachRank(rank.code, rank.name, rank.title) })) });
      setStatHistory(s.history || []);
      setAchievements(a || []);
    } catch {
      // offline
    }
  };

  useEffect(() => {
    refreshHunter();
    loadExtras();
    const refreshRanksOnFocus = () => loadExtras();
    window.addEventListener('focus', refreshRanksOnFocus);
    return () => window.removeEventListener('focus', refreshRanksOnFocus);
  }, [refreshHunter]);

  useEffect(() => () => {
    progressionAudioRef.current?.pause();
    releaseProgressionBgmRef.current?.();
    progressionAudioRef.current = null;
    releaseProgressionBgmRef.current = null;
  }, []);

  useEffect(() => {
    const pausePopupAudio = () => {
      progressionAudioRef.current?.pause();
      progressionAudioRef.current = null;
      releaseProgressionBgmRef.current?.();
      releaseProgressionBgmRef.current = null;
    };
    window.addEventListener('soul-society:audio-suspend', pausePopupAudio);
    return () => window.removeEventListener('soul-society:audio-suspend', pausePopupAudio);
  }, []);

  const closeRewardPopup = () => {
    progressionAudioRef.current?.pause();
    releaseProgressionBgmRef.current?.();
    progressionAudioRef.current = null;
    releaseProgressionBgmRef.current = null;
    setSelectedReward(null);
  };

  const allocatePoint = async (statKey) => {
    try {
      await api.patch('/hunter', { allocateStat: { statKey, points: 1 } });
      await Promise.all([refreshHunter(), loadExtras()]);
      const stat = STAT_META.find((item) => item.key === statKey);
      const statLabel = stat ? `${stat.label} (${stat.meaning})` : statKey;
      pushToast({ tone: 'blue', title: 'Spiritual Attribute Raised', message: `+1 ${statLabel} allocated.` });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Error', message: err.message });
    }
  };

  const switchTitle = async (activeTitle) => {
    await api.patch('/hunter', { activeTitle });
    await refreshHunter();
  };

  const submitCorrection = async (e) => {
    e.preventDefault();
    try {
      await api.post('/stats/correct', {
        statKey: correctModal.key,
        newValue: Number(correctVal),
        reason: correctReason,
      });
      setCorrectModal(null);
      setCorrectReason('');
      await Promise.all([refreshHunter(), loadExtras()]);
      pushToast({ tone: 'blue', title: 'Stat Corrected', message: 'Auditable entry logged.' });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Validation Error', message: err.message });
    }
  };

  const hunter = hunterData?.hunter;
  const stats = hunterData?.stats || {};
  const evolutions = hunterData?.evolutions || [];
  const claimedRanks = ranksData.claims || [];
  const activeBadgeRank = ranksData.ranks.find((rank) => rank.code === ranksData.activeBadgeRankCode);
  const activeBadgeAssets = progressionRewardAssets(activeBadgeRank?.code);

  const claimReward = async () => {
    if (!selectedReward || claiming) return;
    setClaiming(true);
    try {
      const result = await api.post(`/ranks/${selectedReward.code}/claim`);
      if (result?.claim?.is_equipped) notifyProfileIconChanged(selectedReward.code);
      if (settings.audio_enabled && Number(settings.sfx_volume) > 0) {
        progressionAudioRef.current?.pause();
        releaseProgressionBgmRef.current?.();
        releaseProgressionBgmRef.current = soundEngine.pauseBgmForEffect();
        const audio = new Audio(progressionSoundFor(selectedReward.code));
        audio.loop = true;
        audio.volume = Math.min(1, Number(settings.master_volume) * Number(settings.sfx_volume));
        progressionAudioRef.current = audio;
        audio.play().catch(() => {});
      }
      setSelectedReward({ ...selectedReward, justClaimed: true });
      if (result?.progressionItem) setProgressionItemReveal(result.progressionItem);
      await loadExtras();
      await refreshHunter();
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Claim Failed', message: err.message });
      if (err.code === 'RANK_ALREADY_CLAIMED') await loadExtras();
    } finally {
      setClaiming(false);
    }
  };

  const equipBadge = async (code) => {
    try {
      await api.post(`/ranks/${code}/equip`);
      notifyProfileIconChanged(code);
      await loadExtras();
      pushToast({ tone: 'blue', title: 'Profile Badge Equipped', message: 'Your Soul Reaper form badge is now active.' });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Could Not Equip Badge', message: err.message });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn" animationKey={hunterData ? 'loaded' : 'loading'}>
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {activeBadgeAssets.icon ? (
                <img
                  src={activeBadgeAssets.icon}
                  alt={`${activeBadgeRank?.name || 'Soul Reaper'} profile badge`}
                  style={{ width: 64, height: 64, borderRadius: '999px', objectFit: 'cover', border: '2px solid var(--pm-yellow)' }}
                />
              ) : (
                <img
                  src={DEFAULT_PROFILE_ICON}
                  alt="Soul Society default profile icon"
                  style={{ width: 64, height: 64, borderRadius: '999px', objectFit: 'cover', border: '2px solid var(--pm-yellow)' }}
                />
              )}
              <div>
                <div className="system-eyebrow">
                  <DecryptedText text="Soul Reaper Status" />
                </div>
                <h1 className="system-title" style={{ margin: '2px 0', fontSize: '1.7rem' }}>
                  <DecryptedText text={hunter?.hunter_name || ''} />
                </h1>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                  {hunter?.rank_name} • Level <AnimatedNumber value={hunter?.level || 1} /> • Total XP <AnimatedNumber value={hunter?.total_xp || 0} />
                </div>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                Active Title
              </label>
              <select
                className="sys-select"
                value={hunter?.active_title || ''}
                onChange={(e) => switchTitle(e.target.value)}
              >
                {(hunter?.unlocked_titles || ['Awakened Weakest']).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      {/* Eight Stats & Radar */}
      <div className="grid-2">
        <HoloPanel>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem' }}>
              Eight Primary Attributes
            </h2>
            <span className="sys-badge sys-badge--success">
              Unspent Points: {hunter?.stat_points || 0}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {STAT_META.map((m) => {
              const val = Number(stats[m.key] || 10);
              return (
                <div
                  key={m.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    background: 'rgba(255,255,255,0.88)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: m.color }}>
                      {m.label} ({m.abbr})
                    </div>
                    <small style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '.7rem' }}>({m.meaning})</small>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{m.desc}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="system-title" style={{ fontSize: '1.15rem' }}>
                      {val.toFixed(1)}
                    </span>
                    {hunter?.stat_points > 0 && (
                      <button
                        type="button"
                        className="sys-btn"
                        style={{ padding: '4px 8px' }}
                        onClick={() => allocatePoint(m.key)}
                        title={`Allocate +1 to ${m.label} (${m.meaning})`}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="sys-btn sys-btn--ghost"
                      style={{ padding: '4px 8px' }}
                      onClick={() => {
                        setCorrectModal(m);
                        setCorrectVal(String(val));
                      }}
                      title="Correct Stat Entry"
                    >
                      <Edit3 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 10px', fontSize: '1.1rem' }}>
            Attribute Balance &amp; Evolution History
          </h2>
          <StatRadarChart stats={stats} height={260} />

          <div style={{ marginTop: '14px' }}>
            <div className="system-eyebrow" style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <History size={14} /> Unlocked Avatar Forms
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {evolutions.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'rgba(225,6,0,0.08)',
                    border: '1px solid var(--border-strong)',
                    fontSize: '0.8rem',
                  }}
                >
                  <strong>Release {ev.evolution_stage}</strong> — {bleachRank(ev.rank_code, ev.rank_code, ev.title_earned).name} ({bleachRank(ev.rank_code, ev.rank_code, ev.title_earned).title})
                </div>
              ))}
            </div>
          </div>
        </HoloPanel>
      </div>

      <NextFormPreview data={hunterData} />

      {/* Rank Progression Ladder */}
      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Shield size={18} color="var(--holo-blue)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem' }}>
            Soul Reaper Forms by Saga
          </h2>
        </div>
        <div className="grid-4 progression-rank-grid">
          {ranksData.ranks.map((r) => {
            const current = hunter?.rank_code === r.code;
            const rewardAssets = progressionRewardAssets(r.code);
            return (
              <div
                key={r.id}
                className="progression-rank-card"
                style={{
                  padding: '16px',
                  borderRadius: '10px',
                  background: current ? 'rgba(225,6,0,0.08)' : 'rgba(255,255,255,0.88)',
                  border: `1px solid ${current ? r.color_hex : 'var(--border-subtle)'}`,
                }}
              >
                <div className="progression-rank-heading" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                  {!r.masked && rewardAssets.icon && (
                    <img
                      className="progression-rank-icon"
                      src={rewardAssets.icon}
                      alt={`${r.name} icon`}
                      loading="lazy"
                      style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--border-strong)', flexShrink: 0 }}
                    />
                  )}
                  <div className="progression-rank-copy">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '3px' }}>
                      <span className="sys-badge">#{String(r.tier_order).padStart(2, '0')}</span>
                      <span className="system-eyebrow" style={{ fontSize: '0.58rem' }}>FORM</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{r.name}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>SAGA</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{r.title}</div>
                  </div>
                </div>
                {!r.masked && (
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    Lv.{r.min_level} • Stats {Number(r.min_total_stats)} • Mil {r.min_milestones} • Boss {r.min_bosses} • {r.min_streak}d
                  </div>
                )}
                {!r.masked && r.claimable && (
                  <button
                    type="button"
                    className="sys-btn sys-btn--primary"
                    style={{ marginTop: '10px', width: '100%' }}
                    onClick={() => setSelectedReward(r)}
                  >
                    <ImageIcon size={14} /> Claim Form
                  </button>
                )}
                {!r.masked && r.claimed && (
                  <div className="sys-badge sys-badge--success" style={{ marginTop: '10px' }}>
                    <Check size={12} /> CLAIMED
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </HoloPanel>

      {/* Claimed progression forms gallery */}
      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <ImageIcon size={18} color="var(--holo-blue)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem' }}>Unlocked Gallery</h2>
        </div>
        {claimedRanks.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>Claim a form from the progression ladder to add its artwork here.</div>
        ) : (
          <div className="grid-4">
            {claimedRanks.map((claim) => {
              const rank = ranksData.ranks.find((entry) => entry.code === claim.rank_code);
              if (!rank) return null;
              const art = progressionRewardAssets(rank.code);
              return (
                <div key={claim.rank_code} style={{ overflow: 'hidden', borderRadius: '10px', border: '1px solid var(--border-subtle)', background: 'rgba(255,255,255,0.88)' }}>
                  <img src={art.image} alt={rank.name} loading="lazy" style={{ display: 'block', width: '100%', height: '170px', objectFit: 'cover' }} />
                  <div style={{ padding: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src={art.icon} alt="" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }} />
                      <strong>{rank.name}</strong>
                    </div>
                    <button type="button" className="sys-btn" style={{ width: '100%', marginTop: '10px' }} disabled={claim.is_equipped} onClick={() => equipBadge(rank.code)}>
                      {claim.is_equipped ? 'Equipped as Profile Badge' : 'Use as Profile Badge'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </HoloPanel>

      {/* Achievements & Auditable Stat Log */}
      <div className="grid-2">
        <HoloPanel>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <Award size={18} color="var(--gold)" />
            <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem' }}>
              Achievement Collection ({achievements.length})
            </h2>
          </div>
          <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {achievements.map((a) => (
              <div
                key={a.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  opacity: a.unlocked ? 1 : 0.55,
                  background: a.unlocked ? 'rgba(225,6,0,0.06)' : 'rgba(255,255,255,0.88)',
                  border: `1px solid ${a.unlocked ? 'rgba(225,6,0,0.24)' : 'var(--border-subtle)'}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong style={{ color: a.unlocked ? 'var(--gold)' : 'var(--text-primary)' }}>
                    {a.name}
                  </strong>
                  <span className="sys-badge">{a.claimed_at ? 'CLAIMED' : 'READY TO CLAIM'}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  {a.description}
                </div>
              </div>
            ))}
          </div>
        </HoloPanel>

        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>
            Auditable Stat Growth Ledger
          </h2>
          <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {statHistory.length === 0 ? (
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Complete quests or allocate stat points to build your progression log.
              </div>
            ) : (
              statHistory.map((h) => (
                <div
                  key={h.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'rgba(255,255,255,0.88)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.8rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong style={{ textTransform: 'uppercase', color: 'var(--holo-blue)' }}>
                      {(() => { const stat = STAT_META.find((item) => item.key === h.stat_key); return stat ? `${stat.label} (${stat.meaning})` : h.stat_key; })()} {Number(h.delta) >= 0 ? `+${h.delta}` : h.delta}
                    </strong>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                      {h.previous_value} → {h.new_value}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
                    {h.reason} {h.is_correction ? '(User Correction)' : ''}
                  </div>
                </div>
              ))
            )}
          </div>
        </HoloPanel>
      </div>

      <Modal
        open={Boolean(correctModal)}
        onClose={() => setCorrectModal(null)}
        title={`Correct ${correctModal?.label || ''} Stat`}
        eyebrow="Auditable Stat Adjustment"
      >
        <form onSubmit={submitCorrection} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            New Stat Value
            <input
              className="sys-input"
              type="number"
              step="0.1"
              value={correctVal}
              onChange={(e) => setCorrectVal(e.target.value)}
              required
            />
          </label>
          <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Audit Reason (required)
            <textarea
              className="sys-textarea"
              rows={3}
              value={correctReason}
              onChange={(e) => setCorrectReason(e.target.value)}
              placeholder="Explain why this entry is being corrected..."
              required
              minLength={4}
            />
          </label>
          <button type="submit" className="sys-btn sys-btn--primary">
            Save Audited Correction
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedReward)}
        onClose={closeRewardPopup}
        title={selectedReward?.justClaimed ? 'Form Claimed' : `Claim ${selectedReward?.name || 'Form'}`}
        eyebrow="Soul Reaper Progression Reward"
        maxWidth={720}
      >
        {selectedReward && (() => {
          const art = progressionRewardAssets(selectedReward.code);
          const dialogue = progressionDialogue(selectedReward.code);
          return (
            <div>
              <div style={{ position: 'relative', width: 'min(100%, 360px)', aspectRatio: '9 / 16', margin: '0 auto', overflow: 'hidden', borderRadius: '12px', background: '#111' }}>
                <img src={art.image} alt={selectedReward.name} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                <img src={art.icon} alt={`${selectedReward.name} icon`} style={{ position: 'absolute', right: 14, bottom: 14, width: 76, height: 76, borderRadius: '50%', objectFit: 'cover', border: '3px solid white', boxShadow: '0 5px 24px rgba(0,0,0,.5)' }} />
              </div>
              <div style={{ marginTop: '16px', padding: '14px 16px', borderRadius: '10px', border: '1px solid var(--border-strong)', background: 'rgba(225,6,0,0.06)', textAlign: 'center' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  “{dialogue.romaji}”
                </div>
                <div style={{ marginTop: '4px', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                  {dialogue.meaning}
                </div>
                <div style={{ marginTop: '12px', color: 'var(--text-primary)', fontSize: '0.88rem', fontWeight: 600 }}>
                  {dialogue.motivation}
                </div>
              </div>
              <p style={{ color: 'var(--text-secondary)', margin: '14px 0' }}>
                {selectedReward.justClaimed
                  ? `${selectedReward.name} has been added to your unlocked form gallery and equipped as your profile badge.`
                  : `Claim ${selectedReward.name} to add its artwork to your gallery and equip its icon as your profile badge.`}
              </p>
              {!selectedReward.justClaimed && (
                <button type="button" className="sys-btn sys-btn--primary" style={{ width: '100%' }} onClick={claimReward} disabled={claiming}>
                  {claiming ? 'Claiming…' : `Claim ${selectedReward.name}`}
                </button>
              )}
              {selectedReward.justClaimed && <div className="sys-badge sys-badge--success"><Check size={14} /> ADDED TO GALLERY</div>}
            </div>
          );
        })()}
      </Modal>
      <ZanpakutoReveal item={progressionItemReveal} onClose={() => setProgressionItemReveal(null)} />
    </div>
  );
}
