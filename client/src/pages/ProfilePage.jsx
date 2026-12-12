import React, { useEffect, useState } from 'react';
import { Plus, Edit3, Award, History, Shield } from 'lucide-react';
import { STAT_META } from '../config/constants.js';
import { bleachRank } from '../config/bleachTheme.js';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { RankEmblem } from '../components/hunter/RankEmblem.jsx';
import { StatRadarChart } from '../components/hunter/StatRadarChart.jsx';
import {
  AnimatedNumber,
  DecryptedText,
  ScrollReveal,
  SpotlightCard,
} from '../components/fx/index.js';

export function ProfilePage() {
  const { hunterData, assetUrls, refreshHunter, pushToast } = useHunter();
  const [ranksData, setRanksData] = useState({ ranks: [] });
  const [statHistory, setStatHistory] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [correctModal, setCorrectModal] = useState(null);
  const [correctVal, setCorrectVal] = useState('');
  const [correctReason, setCorrectReason] = useState('');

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
  }, [refreshHunter]);

  const allocatePoint = async (statKey) => {
    try {
      await api.patch('/hunter', { allocateStat: { statKey, points: 1 } });
      await Promise.all([refreshHunter(), loadExtras()]);
      const statLabel = STAT_META.find((stat) => stat.key === statKey)?.label || statKey;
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {assetUrls?.hunter_avatar ? (
                <img
                  src={assetUrls.hunter_avatar}
                  alt={hunter?.hunter_name || 'Soul Reaper'}
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: '999px',
                    objectFit: 'cover',
                    border: '2px solid var(--pm-yellow)',
                  }}
                />
              ) : (
                <RankEmblem code={hunter?.rank_code || 'E'} color={hunter?.rank_color || '#e10600'} size={64} />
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
                        title={`Allocate +1 to ${m.label}`}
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

      {/* Rank Progression Ladder */}
      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Shield size={18} color="var(--holo-blue)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem' }}>
            Zanpakuto Release Progression
          </h2>
        </div>
        <div className="grid-4">
          {ranksData.ranks.map((r) => {
            const current = hunter?.rank_code === r.code;
            return (
              <div
                key={r.id}
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: current ? 'rgba(225,6,0,0.08)' : 'rgba(255,255,255,0.88)',
                  border: `1px solid ${current ? r.color_hex : 'var(--border-subtle)'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <RankEmblem code={r.masked ? '?' : r.code} color={r.color_hex} size={34} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{r.name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{r.title}</div>
                  </div>
                </div>
                {!r.masked && (
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    Lv.{r.min_level} • Stats {Number(r.min_total_stats)} • Mil {r.min_milestones} • Boss {r.min_bosses} • {r.min_streak}d
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </HoloPanel>

      {/* Achievements & Auditable Stat Log */}
      <div className="grid-2">
        <HoloPanel>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <Award size={18} color="var(--gold)" />
            <h2 className="system-title" style={{ margin: 0, fontSize: '1.1rem' }}>
              Achievements ({achievements.filter((a) => a.unlocked).length}/{achievements.length})
            </h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
                  <span className="sys-badge">{a.unlocked ? 'UNLOCKED' : a.rarity}</span>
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
                      {h.stat_key} {Number(h.delta) >= 0 ? `+${h.delta}` : h.delta}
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
    </div>
  );
}
