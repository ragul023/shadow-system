import React, { useEffect, useState } from 'react';
import { Flame, Swords, CheckCircle2, ShieldAlert } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { GlowProgressBar } from '../components/common/GlowProgressBar.jsx';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { DungeonBossVisual } from '../components/visuals/DungeonBossVisual.jsx';
import {
  DecryptedText,
  MeteorsOverlay,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
} from '../components/fx/index.js';

export function DungeonsPage() {
  const { refreshHunter, handleRewardFeedback, setActiveCinematic, pushToast } = useHunter();
  const [dungeons, setDungeons] = useState([]);
  const [runs, setRuns] = useState([]);
  const [bosses, setBosses] = useState([]);
  const [activeTheme, setActiveTheme] = useState('dark_castle');
  const [previewBossMode, setPreviewBossMode] = useState(false);

  const [victoryBoss, setVictoryBoss] = useState(null);
  const [victoryNotes, setVictoryNotes] = useState('');

  const loadAll = async () => {
    const [d, b] = await Promise.all([api.get('/dungeons'), api.get('/bosses')]);
    setDungeons(d.dungeons || []);
    setRuns(d.runs || []);
    setBosses(b || []);
  };

  useEffect(() => {
    soundEngine.setSceneAmbience('dungeon');
    loadAll();
  }, []);

  const enterDungeon = async (dungeon) => {
    try {
      setActiveTheme(dungeon.environment_theme);
      setPreviewBossMode(false);
      await api.post(`/dungeons/${dungeon.id}/enter`, {});
      pushToast({ tone: 'blue', title: 'Gate Entered', message: `Entered ${dungeon.name}.` });
      await loadAll();
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Gate Locked', message: err.message });
    }
  };

  const advanceRun = async (run) => {
    try {
      const res = await api.post(`/dungeons/runs/${run.id}/advance`, { increment: 1 });
      if (res.reward) {
        handleRewardFeedback(res.reward);
      } else {
        pushToast({ tone: 'blue', title: 'Stage Progressed', message: `Stage ${res.run.current_stage} updated.` });
      }
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Notice', message: err.message });
    }
  };

  const defeatBoss = async (e) => {
    e.preventDefault();
    if (!victoryBoss) return;
    try {
      const res = await api.post(`/bosses/${victoryBoss.id}/victory`, {
        verificationNotes: victoryNotes,
      });
      soundEngine.playSfx('boss_victory');
      setVictoryBoss(null);
      setVictoryNotes('');
      setActiveCinematic({
        type: 'boss_victory',
        bossName: res.boss.name,
        summary: `Earned ${res.boss.xp_reward} XP & ${res.boss.currency_reward} Gold.${
          res.unlockedSoldier ? ` Soul Reaper recruited: ${res.unlockedSoldier.name}` : ''
        }`,
      });
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Boss Encounter', message: err.message });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="shadow" beam style={{ padding: '12px' }}>
          <MeteorsOverlay count={8} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px', padding: '0 4px' }}>
            <div>
              <div className="system-eyebrow" style={{ color: 'var(--pm-yellow)' }}>
                <DecryptedText text={`Instance Dimension • ${activeTheme.replace('_', ' ').toUpperCase()}`} />
              </div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.35rem' }}>
                Hollow Incursions &amp; Battles
              </h1>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <select
                className="sys-select"
                style={{ width: 'auto' }}
                value={activeTheme}
                onChange={(e) => setActiveTheme(e.target.value)}
              >
                <option value="ancient_ruins">Seireitei Archive</option>
                <option value="shadow_forest">Hueco Mundo</option>
                <option value="frozen_dungeon">Karakura Town</option>
                <option value="dark_castle">Las Noches</option>
                <option value="underground_chamber">Soul King Palace</option>
                <option value="mystical_dimension">Dangai</option>
              </select>
              <button
                type="button"
                className={`sys-btn ${previewBossMode ? 'sys-btn--shadow' : 'sys-btn--ghost'}`}
                onClick={() => {
                  const next = !previewBossMode;
                  setPreviewBossMode(next);
                  soundEngine.setSceneAmbience(next ? 'boss' : 'dungeon');
                }}
              >
                {previewBossMode ? 'Hollow Entity View' : 'Incursion View'}
              </button>
            </div>
          </div>
          <DungeonBossVisual theme={activeTheme} isBoss={previewBossMode} height={300} />
        </SpotlightCard>
      </ScrollReveal>

      {/* Active Runs */}
      {runs.filter((r) => r.status === 'active').length > 0 && (
        <HoloPanel variant="glow">
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>
            Active Dungeon Runs
          </h2>
          <div className="grid-2">
            {runs
              .filter((r) => r.status === 'active')
              .map((run) => {
                const d = dungeons.find((x) => x.id === run.dungeon_id);
                const stage = d?.stages?.find((s) => s.stage_number === run.current_stage);
                return (
                  <div
                    key={run.id}
                    style={{
                      padding: '14px',
                      borderRadius: '10px',
                      background: 'rgba(255,255,255,0.88)',
                      border: '1px solid var(--border-strong)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{run.dungeon_name}</strong>
                      <span className="sys-badge">Stage {run.current_stage}</span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {stage?.title}: {stage?.completion_criteria}
                    </div>
                    <GlowProgressBar
                      value={run.stage_progress}
                      max={stage?.target_count || 1}
                      sublabel={`${run.stage_progress} / ${stage?.target_count || 1}`}
                    />
                    <button type="button" className="sys-btn sys-btn--primary" onClick={() => advanceRun(run)}>
                      <CheckCircle2 size={15} /> Log Stage Progress (+1)
                    </button>
                  </div>
                );
              })}
          </div>
        </HoloPanel>
      )}

      {/* Available Hollow Incursions */}
      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Flame size={18} color="var(--holo-blue)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.15rem' }}>
            Instance Gates
          </h2>
        </div>
        <div className="grid-2">
          {dungeons.map((d) => (
            <div
              key={d.id}
              style={{
                padding: '14px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.88)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{d.name}</strong>
                <span className="sys-badge sys-badge--purple">{d.difficulty}</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{d.description}</p>
              <div style={{ fontSize: '0.76rem', color: 'var(--gold)', fontFamily: 'var(--font-mono)' }}>
                Reward: +{d.xp_reward} XP • +{d.currency_reward} Gold • {d.duration_days}d limit
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                <button type="button" className="sys-btn sys-btn--primary" onClick={() => enterDungeon(d)}>
                  Enter Gate
                </button>
                <button
                  type="button"
                  className="sys-btn sys-btn--ghost"
                  onClick={() => {
                    setActiveTheme(d.environment_theme);
                    setPreviewBossMode(false);
                  }}
                >
                  Preview Realm
                </button>
              </div>
            </div>
          ))}
        </div>
      </HoloPanel>

      {/* Boss Encounters */}
      <HoloPanel variant="shadow">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Swords size={18} color="var(--danger)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.15rem' }}>
            Boss Encounters (Real-World Milestone Challenges)
          </h2>
        </div>
        <div className="grid-2">
          {bosses.map((b) => {
            const defeated = Boolean(b.user_defeated_at);
            return (
              <div
                key={b.id}
                style={{
                  padding: '14px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.88)',
                  border: `1px solid ${defeated ? 'var(--success)' : 'rgba(255,93,115,0.45)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div className="system-eyebrow" style={{ color: defeated ? 'var(--success)' : 'var(--danger)' }}>
                      {b.title}
                    </div>
                    <strong style={{ fontSize: '1.05rem' }}>{b.name}</strong>
                  </div>
                  <span className={`sys-badge ${defeated ? 'sys-badge--success' : 'sys-badge--danger'}`}>
                    {defeated ? 'VANQUISHED' : b.difficulty}
                  </span>
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  <strong>Victory Condition:</strong> {b.real_world_criteria}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--gold)' }}>
                  Drops: +{b.xp_reward} XP • +{b.currency_reward} Gold
                  {b.reward_soldier_code ? ` • Soul Reaper recruit: ${b.reward_soldier_code.toUpperCase()}` : ''}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {!defeated && (
                    <button
                      type="button"
                      className="sys-btn sys-btn--gold"
                      onClick={() => {
                        setActiveTheme(b.environment_theme);
                        setPreviewBossMode(true);
                        soundEngine.setSceneAmbience('boss');
                        setVictoryBoss(b);
                      }}
                    >
                      <ShieldAlert size={15} /> Claim Real-World Victory
                    </button>
                  )}
                  <button
                    type="button"
                    className="sys-btn sys-btn--ghost"
                    onClick={() => {
                      setActiveTheme(b.environment_theme);
                      setPreviewBossMode(true);
                    }}
                  >
                    Inspect Hollow Arena
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </HoloPanel>

      <Modal
        open={Boolean(victoryBoss)}
        onClose={() => setVictoryBoss(null)}
        title={`Confirm Victory: ${victoryBoss?.name || ''}`}
        eyebrow="Real-World Proof Required"
      >
        <form onSubmit={defeatBoss} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            <strong>Required Criteria:</strong> {victoryBoss?.real_world_criteria}
          </div>
          <textarea
            className="sys-textarea"
            rows={4}
            placeholder="Describe the real-world milestone you completed (project link, workout log, interview outcome, lessons learned)..."
            value={victoryNotes}
            onChange={(e) => setVictoryNotes(e.target.value)}
            required
            minLength={8}
          />
          <button type="submit" className="sys-btn sys-btn--gold">
            Execute Final Strike &amp; Extract Rewards
          </button>
        </form>
      </Modal>
    </div>
  );
}
