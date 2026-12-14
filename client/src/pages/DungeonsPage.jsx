import React, { useEffect, useState } from 'react';
import { Flame, Swords, CheckCircle2, ShieldAlert, Edit3, Image as ImageIcon } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { GlowProgressBar } from '../components/common/GlowProgressBar.jsx';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { BossIcon } from '../components/bosses/BossIcon.jsx';
import { characterRarity } from '../config/characterRarity.js';
import { bossIconPath } from '../config/bossIcons.js';
import { INCURSION_PATH_IMAGE_OPTIONS } from '../config/incursionPathAssets.js';
import { RealmSelect } from '../components/realms/RealmSelect.jsx';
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
  const [regions, setRegions] = useState([]);
  const [selectedPathNumber, setSelectedPathNumber] = useState(1);
  const [completingRunId, setCompletingRunId] = useState(null);
  const [taskEditDungeon, setTaskEditDungeon] = useState(null);
  const [taskDraft, setTaskDraft] = useState('');
  const [taskRealmId, setTaskRealmId] = useState('');
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [imageTargetPath, setImageTargetPath] = useState(1);
  const [selectedImagePath, setSelectedImagePath] = useState('');
  const [savingPathImage, setSavingPathImage] = useState(false);

  const [victoryBoss, setVictoryBoss] = useState(null);
  const [victoryNotes, setVictoryNotes] = useState('');

  const loadAll = async () => {
    const [d, b, realmList] = await Promise.all([api.get('/dungeons'), api.get('/bosses'), api.get('/world')]);
    setDungeons(d.dungeons || []);
    setRuns(d.runs || []);
    setBosses(b || []);
    setRegions(realmList || []);
  };

  const paths = [...new Map(dungeons.map((dungeon) => [dungeon.story_path_number, {
    number: dungeon.story_path_number,
    title: dungeon.story_path_title,
    image: dungeon.path_image || dungeon.story_path_image,
    instances: dungeons.filter((item) => item.story_path_number === dungeon.story_path_number),
  }])).values()];
  const selectedPath = paths.find((path) => path.number === selectedPathNumber) || paths[0];
  const openPathImagePicker = () => {
    const path = paths.find((entry) => entry.number === selectedPathNumber) || paths[0];
    if (!path) return;
    setImageTargetPath(path.number);
    setSelectedImagePath(path.image || INCURSION_PATH_IMAGE_OPTIONS[path.number - 1]?.src || INCURSION_PATH_IMAGE_OPTIONS[0].src);
    setImagePickerOpen(true);
  };

  const savePathImage = async () => {
    setSavingPathImage(true);
    try {
      await api.patch(`/dungeons/paths/${imageTargetPath}/image`, { imagePath: selectedImagePath });
      setSelectedPathNumber(imageTargetPath);
      setImagePickerOpen(false);
      await loadAll();
      pushToast({ tone: 'blue', title: 'Path Artwork Updated', message: `Path ${String(imageTargetPath).padStart(2, '0')} now uses the selected image.` });
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Update Artwork', message: error.message });
    } finally {
      setSavingPathImage(false);
    }
  };

  const editInstanceTasks = (dungeon) => {
    const current = dungeon.user_tasks?.length
      ? dungeon.user_tasks
      : (dungeon.stages || []).map((stage) => stage.completion_criteria);
    setTaskEditDungeon(dungeon);
    setTaskDraft(current.join('\n'));
    setTaskRealmId(dungeon.region_id || '');
  };

  const saveInstanceTasks = async (event) => {
    event.preventDefault();
    const tasks = taskDraft.split(/\r?\n/).map((task) => task.trim()).filter(Boolean);
    try {
      await api.patch(`/dungeons/instances/${taskEditDungeon.id}/tasks`, { tasks, regionId: taskRealmId || null });
      setTaskEditDungeon(null);
      await loadAll();
      pushToast({ tone: 'blue', title: 'Operation Tasks Saved', message: 'Your custom real-life task list is ready.' });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Could Not Save Tasks', message: err.message });
    }
  };

  useEffect(() => {
    soundEngine.setSceneAmbience('dungeon');
    loadAll();
  }, []);

  const enterDungeon = async (dungeon) => {
    try {
      await api.post(`/dungeons/${dungeon.id}/enter`, {});
      pushToast({ tone: 'blue', title: 'Gate Entered', message: `Entered ${dungeon.name}.` });
      await loadAll();
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Gate Locked', message: err.message });
    }
  };

  const advanceRun = async (run) => {
    if (completingRunId) return;
    setCompletingRunId(run.id);
    try {
      const res = await api.post(`/dungeons/runs/${run.id}/advance`, { increment: 1 });
      if (res.reward) {
        handleRewardFeedback(res.reward);
      } else {
        pushToast({ tone: 'blue', title: 'Stage Progressed', message: `Stage ${res.run.current_stage} updated.` });
      }
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Could Not Complete Goal', message: err.message });
      setCompletingRunId(null);
      return;
    }

    try {
      await Promise.all([refreshHunter(), loadAll()]);
    } catch {
      pushToast({ tone: 'blue', title: 'Goal Saved', message: 'Your progress was saved, but this page could not refresh. Reload to see the latest status.' });
    } finally {
      setCompletingRunId(null);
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
        bossIconSrc: bossIconPath(res.boss.code),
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
                <DecryptedText text={selectedPath ? `Bleach Story Path • ${String(selectedPath.number).padStart(2, '0')}` : 'Bleach Story Paths'} />
              </div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.35rem' }}>
                Hollow Incursions &amp; Battles
              </h1>
            </div>
          </div>
          <div style={{ position: 'relative', width: '100%', height: 300, overflow: 'hidden', border: '1px solid var(--border-subtle)', background: '#10151d' }}>
            {selectedPath && <img key={selectedPath.image} src={selectedPath.image} alt={selectedPath.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'opacity .45s ease' }} />}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,.78), transparent 85%)' }} />
            <button type="button" className="sys-btn sys-btn--primary" onClick={openPathImagePicker} disabled={!selectedPath} style={{ position: 'absolute', top: 12, right: 12, zIndex: 2, padding: '7px 10px', fontSize: '.76rem' }}><ImageIcon size={14} /> Change Path Image</button>
            {selectedPath && <div style={{ position: 'absolute', left: 20, bottom: 18, maxWidth: 'min(640px, 90%)', color: 'white' }}>
              <div className="system-eyebrow" style={{ color: 'var(--pm-yellow)' }}>PATH {String(selectedPath.number).padStart(2, '0')} / 20 · 4 INSTANCES · 4 BOSSES</div>
              <h2 style={{ margin: '4px 0', fontSize: 'clamp(1.05rem, 2.5vw, 1.7rem)' }}>{selectedPath.title}</h2>
              <div style={{ fontSize: '.82rem', opacity: .84 }}>Choose an operation, customize its real-life tasks, and clear its linked boss.</div>
            </div>}
          </div>
        </SpotlightCard>
      </ScrollReveal>

      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
          <Flame size={17} color="var(--holo-blue)" />
          <strong>Story Path</strong>
          <span className="sys-badge">20 PATHS</span>
          <span className="sys-badge">80 INSTANCES</span>
          <span className="sys-badge">80 BOSSES</span>
        </div>
        <select className="sys-select" value={selectedPathNumber} onChange={(event) => setSelectedPathNumber(Number(event.target.value))} aria-label="Choose story path">
          {paths.map((path) => <option key={path.number} value={path.number}>{String(path.number).padStart(2, '0')} · {path.title}</option>)}
        </select>
      </HoloPanel>

      {/* Ordered Path Gates */}
      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Flame size={18} color="var(--holo-blue)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.15rem' }}>
            {selectedPath?.title || 'Path Instances'}
          </h2>
        </div>
        <div className="grid-2">
          {[...(selectedPath?.instances || [])].sort((a, b) => a.instance_order - b.instance_order).map((d) => {
            const dungeonRuns = runs.filter((run) => run.dungeon_id === d.id);
            const activeRun = dungeonRuns.find((run) => run.status === 'active');
            const completedRun = dungeonRuns.find((run) => run.status === 'completed');
            const previousGate = selectedPath?.instances.find((instance) => instance.instance_order === d.instance_order - 1);
            const previousGateCleared = !previousGate || runs.some((run) => run.dungeon_id === previousGate.id && run.status === 'completed');
            const locked = !activeRun && !completedRun && !previousGateCleared;
            const currentStage = activeRun && (d.stages || []).find((stage) => stage.stage_number === activeRun.current_stage);
            const currentTask = activeRun && (d.user_tasks?.[activeRun.current_stage - 1] || currentStage?.completion_criteria);
            const statusLabel = activeRun ? `ACTIVE · STAGE ${activeRun.current_stage}/3` : completedRun ? 'CLEARED' : locked ? 'LOCKED' : 'AVAILABLE';
            return (
            <div
              key={d.id}
              style={{
                padding: '14px',
                borderRadius: '10px',
                background: activeRun ? 'rgba(225,6,0,.06)' : completedRun ? 'rgba(32,150,95,.08)' : locked ? 'rgba(30,35,45,.5)' : 'rgba(255,255,255,0.88)',
                border: `1px solid ${activeRun ? 'var(--pm-yellow)' : completedRun ? 'var(--success)' : 'var(--border-subtle)'}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                opacity: locked ? .7 : 1,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{String(d.instance_order).padStart(2, '0')} · {d.name}</strong>
                <span className={`sys-badge ${activeRun ? 'sys-badge--purple' : completedRun ? 'sys-badge--success' : ''}`}>{statusLabel}</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{d.description}</p>
              <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(225,6,0,.05)', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <strong style={{ fontSize: '.8rem' }}>Your Real-Life Tasks</strong>
                  <button type="button" className="sys-btn sys-btn--ghost" style={{ padding: '4px 7px', fontSize: '.7rem' }} onClick={() => editInstanceTasks(d)}><Edit3 size={12} /> Customize</button>
                </div>
                {(d.user_tasks?.length ? d.user_tasks : (d.stages || []).map((stage) => stage.completion_criteria)).map((task, taskIndex) => <div key={taskIndex} style={{ color: 'var(--text-secondary)', fontSize: '.75rem', marginTop: 3 }}>• {task}</div>)}
              </div>
              {d.realm_name && <div className="system-eyebrow">Assigned Realm: {d.realm_name}</div>}
              <div style={{ fontSize: '0.76rem', color: 'var(--gold)', fontFamily: 'var(--font-mono)' }}>
                Reward: +{d.xp_reward} XP • +{d.currency_reward} Gold • {d.duration_days}d limit
              </div>
              {activeRun && <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', borderRadius: 8, background: 'rgba(225,6,0,.07)', border: '1px solid var(--border-subtle)' }}>
                <strong style={{ fontSize: '.82rem' }}>{currentStage?.title || `Stage ${activeRun.current_stage}`} · Current Objective</strong>
                <span style={{ color: 'var(--text-secondary)', fontSize: '.8rem' }}>{currentTask}</span>
                <GlowProgressBar value={activeRun.stage_progress} max={currentStage?.target_count || 1} sublabel={`Stage ${activeRun.current_stage} of ${d.stages?.length || 3}`} />
              </div>}
              <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                {activeRun ? (
                  <button type="button" className="sys-btn sys-btn--primary" onClick={() => advanceRun(activeRun)} disabled={Boolean(completingRunId)}>
                    <CheckCircle2 size={15} /> {completingRunId === activeRun.id ? 'Saving Progress…' : 'Mark This Objective Complete'}
                  </button>
                ) : completedRun ? (
                  <button type="button" className="sys-btn sys-btn--ghost" disabled><CheckCircle2 size={15} /> Gate Cleared</button>
                ) : locked ? (
                  <button type="button" className="sys-btn sys-btn--ghost" disabled>Clear Gate {String(d.instance_order - 1).padStart(2, '0')} First</button>
                ) : (
                  <button type="button" className="sys-btn sys-btn--primary" onClick={() => enterDungeon(d)} disabled={Boolean(completingRunId)}>Enter Gate</button>
                )}
              </div>
            </div>
            );
          })}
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
          {bosses.filter((boss) => (selectedPath?.instances || []).some((instance) => instance.id === boss.dungeon_id)).map((b) => {
            const defeated = Boolean(b.user_defeated_at);
            const rarity = characterRarity(b);
            const instanceCleared = runs.some((run) => run.dungeon_id === b.dungeon_id && run.status === 'completed');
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <BossIcon name={b.name} size={58} src={bossIconPath(b.code)} />
                    <div style={{ minWidth: 0 }}>
                      <div className="system-eyebrow" style={{ color: rarity.color }}>
                        {rarity.label} Character · {b.title}
                      </div>
                      <strong style={{ fontSize: '1.05rem', overflowWrap: 'anywhere' }}>{b.name}</strong>
                    </div>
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
                  {b.reward_soldier_code ? ` • Soul Reaper Collection: ${b.reward_soldier_code.toUpperCase()}` : ''}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {!defeated && (
                    <button
                      type="button"
                      className="sys-btn sys-btn--gold"
                      disabled={!instanceCleared}
                      title={instanceCleared ? 'Claim this boss victory' : 'Clear its linked instance first'}
                      onClick={() => {
                        soundEngine.setSceneAmbience('boss');
                        setVictoryBoss(b);
                      }}
                    >
                      <ShieldAlert size={15} /> {instanceCleared ? 'Claim Real-World Victory' : 'Clear Linked Instance First'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="sys-btn sys-btn--ghost"
                    onClick={() => {
                      soundEngine.setSceneAmbience('boss');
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-subtle)', background: 'rgba(225,6,0,.05)' }}>
            <BossIcon name={victoryBoss?.name || 'Boss'} size={72} src={bossIconPath(victoryBoss?.code)} />
            <div>
              <div className="system-eyebrow">BOSS ENCOUNTER</div>
              <strong>{victoryBoss?.name}</strong>
              <div style={{ color: characterRarity(victoryBoss).color, fontSize: '.78rem', fontWeight: 700 }}>{characterRarity(victoryBoss).label}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '.8rem' }}>{victoryBoss?.title}</div>
            </div>
          </div>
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

      <Modal open={Boolean(taskEditDungeon)} onClose={() => setTaskEditDungeon(null)} title="Customize Real-Life Tasks" eyebrow={taskEditDungeon?.name || 'Instance Mission Editor'}>
        <form onSubmit={saveInstanceTasks} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '.82rem' }}>Write exactly 3 real-life objectives, one per line, to match this instance’s 3 stages. These are saved to your account and do not change any rewards.</p>
          <RealmSelect regions={regions} value={taskRealmId} onChange={setTaskRealmId} label="Realm for this operation and its rewards" />
          <textarea className="sys-textarea" rows={8} value={taskDraft} onChange={(event) => setTaskDraft(event.target.value)} required minLength={2} maxLength={6000} placeholder={'Study for 30 focused minutes\nComplete one planned workout\nFinish a meaningful project milestone'} />
          <button type="submit" className="sys-btn sys-btn--primary">Save My Tasks</button>
        </form>
      </Modal>

      <Modal open={imagePickerOpen} onClose={() => setImagePickerOpen(false)} title="Choose Hollow Incursion Artwork" eyebrow="Path Image Gallery" maxWidth={900}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ color: 'var(--text-secondary)', fontSize: '.82rem' }}>
            Story path
            <select className="sys-select" value={imageTargetPath} onChange={(event) => {
              const number = Number(event.target.value);
              const path = paths.find((entry) => entry.number === number);
              setImageTargetPath(number);
              setSelectedImagePath(path?.image || INCURSION_PATH_IMAGE_OPTIONS[number - 1]?.src || INCURSION_PATH_IMAGE_OPTIONS[0].src);
            }}>
              {paths.map((path) => <option key={path.number} value={path.number}>Path {String(path.number).padStart(2, '0')} · {path.title}</option>)}
            </select>
          </label>
          <div className="incursion-image-picker-grid">
            {INCURSION_PATH_IMAGE_OPTIONS.map((option) => (
              <button key={option.number} type="button" className={`incursion-image-option ${selectedImagePath === option.src ? 'is-selected' : ''}`} onClick={() => setSelectedImagePath(option.src)} aria-pressed={selectedImagePath === option.src}>
                <img src={option.src} alt={`Story path artwork option ${option.number}`} loading="lazy" />
                <span>{selectedImagePath === option.src ? 'Selected' : `Artwork ${String(option.number).padStart(2, '0')}`}</span>
              </button>
            ))}
          </div>
          <button type="button" className="sys-btn sys-btn--primary" disabled={savingPathImage || !selectedImagePath} onClick={savePathImage}>{savingPathImage ? 'Saving…' : `Apply Image to Path ${String(imageTargetPath).padStart(2, '0')}`}</button>
        </div>
      </Modal>
    </div>
  );
}
