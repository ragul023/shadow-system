import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Flame,
  Pause,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { DIFFICULTIES, STAT_META } from '../config/constants.js';
import { useHunter } from '../context/HunterContext.jsx';
import { useSync } from '../context/SyncContext.jsx';
import { enqueueOfflineMutation, loadLocalCache, saveLocalCache } from '../db/indexedDb.js';
import { api } from '../services/apiClient.js';
import { istDateTimeInputToIso, toIstDateTimeInput } from '../services/istDateTime.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { RealmSelect } from '../components/realms/RealmSelect.jsx';
import {
  DecryptedText,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../components/fx/index.js';

export function QuestBoardPage() {
  const { refreshHunter, handleRewardFeedback, pushToast } = useHunter();
  const { refreshQueueCount } = useSync();

  const [quests, setQuests] = useState([]);
  const [habits, setHabits] = useState([]);
  const [categories, setCategories] = useState([]);
  const [regions, setRegions] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [dataReady, setDataReady] = useState(false);
  const [activeTimer, setActiveTimer] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active_all');
  const [groupByCampaign, setGroupByCampaign] = useState(false);

  const [questModalOpen, setQuestModalOpen] = useState(false);
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    name: '',
    description: '',
    categoryId: '',
    regionId: '',
    campaignId: '',
    questType: 'side',
    difficulty: 'normal',
    estimatedMinutes: 30,
    primaryStat: 'focus',
    secondaryStat: 'discipline',
    recurrenceFrequency: '',
    dueAt: '',
    reminderMinutes: '5',
  });
  const [habitForm, setHabitForm] = useState({ name: '', description: '', difficulty: 'easy', regionId: '', reminderTime: '' });

  const loadAll = useCallback(async () => {
    try {
      const [q, h, cat, camp, acts, realmList] = await Promise.all([
        api.get('/quests'),
        api.get('/habits'),
        api.get('/categories'),
        api.get('/campaigns'),
        api.get('/activities'),
        api.get('/world'),
      ]);
      setQuests(q || []);
      setHabits(h || []);
      setCategories(cat || []);
      setCampaigns(camp || []);
      setRegions(realmList || []);
      await saveLocalCache('questsList', q || []);
      const running = (acts || []).find((a) => a.status === 'running' || a.status === 'paused');
      if (running) setActiveTimer(running);
    } catch {
      const cached = await loadLocalCache('questsList');
      if (cached) setQuests(cached);
    } finally {
      setDataReady(true);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') {
      if (activeTimer) setElapsedSec(activeTimer.accumulated_seconds || 0);
      return;
    }
    const tick = () => {
      const sinceResume = activeTimer.last_resumed_at
        ? Math.max(0, Math.floor((Date.now() - new Date(activeTimer.last_resumed_at).getTime()) / 1000))
        : 0;
      setElapsedSec((activeTimer.accumulated_seconds || 0) + sinceResume);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  const createQuest = async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      description: form.description,
      categoryId: form.categoryId || null,
      regionId: form.regionId || null,
      campaignId: form.campaignId || null,
      questType: form.questType,
      difficulty: form.difficulty,
      dueDate: !form.recurrenceFrequency ? istDateTimeInputToIso(form.dueAt) : null,
      reminderMinutes: !form.recurrenceFrequency && form.dueAt ? Number(form.reminderMinutes) : null,
      estimatedMinutes: Number(form.estimatedMinutes || 30),
      statRewards: { [form.primaryStat]: 0.6, [form.secondaryStat]: 0.4 },
      recurrence: form.recurrenceFrequency ? { frequency: form.recurrenceFrequency, intervalCount: 1 } : null,
    };

    try {
      if (!navigator.onLine) {
        await enqueueOfflineMutation({ entityType: 'quest', action: 'create_quest', payload });
        await refreshQueueCount();
        setQuestModalOpen(false);
        pushToast({ tone: 'warn', title: 'Quest Queued Offline', message: 'Will sync when reconnected.' });
        return;
      }
      await api.post('/quests', payload);
      soundEngine.playSfx('quest_accept');
      setQuestModalOpen(false);
      setForm({ ...form, name: '', description: '', dueAt: '', reminderMinutes: '5' });
      await loadAll();
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Error', message: err.message });
    }
  };

  const completeQuest = async (q) => {
    try {
      if (!navigator.onLine) {
        await enqueueOfflineMutation({
          entityType: 'quest',
          entityId: q.id,
          action: 'complete_quest',
          payload: { actualMinutes: q.estimated_minutes },
        });
        await refreshQueueCount();
        setQuests((prev) => prev.map((x) => (x.id === q.id ? { ...x, status: 'completed' } : x)));
        pushToast({ tone: 'warn', title: 'Queued Offline', message: `"${q.name}" queued for XP sync.` });
        return;
      }
      const res = await api.post(`/quests/${q.id}/complete`, {
        actualMinutes: q.actual_minutes || q.estimated_minutes,
        qualityRating: 4,
      });
      handleRewardFeedback(res.reward);
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Notice', message: err.message });
    }
  };

  const startTimerForQuest = async (q) => {
    try {
      const s = await api.post('/activities/start', {
        title: q.name,
        questId: q.id,
        categoryId: q.category_id,
        regionId: q.region_id,
      });
      setActiveTimer(s);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Timer Error', message: err.message });
    }
  };

  const pauseOrResumeTimer = async () => {
    if (!activeTimer) return;
    const endpoint = activeTimer.status === 'running' ? 'pause' : 'resume';
    const updated = await api.post(`/activities/${activeTimer.id}/${endpoint}`, {});
    setActiveTimer(updated);
  };

  const stopTimer = async () => {
    if (!activeTimer) return;
    await api.post(`/activities/${activeTimer.id}/stop`, {});
    setActiveTimer(null);
    setElapsedSec(0);
    await loadAll();
    pushToast({ tone: 'blue', title: 'Session Recorded', message: 'Verified focus minutes added to quest.' });
  };

  const uploadQuestEvidence = async (questId, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('questId', questId);
    fd.append('files', file);
    try {
      await api.post('/activities/evidence', fd);
      pushToast({ tone: 'blue', title: 'Evidence Attached', message: `${file.name} securely stored.` });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Upload Failed', message: err.message });
    }
  };

  const checkInHabit = async (habit) => {
    try {
      const res = await api.post(`/habits/${habit.id}/check-in`, {});
      handleRewardFeedback(res.reward);
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Habit Notice', message: err.message });
    }
  };

  const createHabit = async (e) => {
    e.preventDefault();
    await api.post('/habits', { ...habitForm, regionId: habitForm.regionId || null, reminderTime: habitForm.reminderTime || null });
    setHabitModalOpen(false);
    setHabitForm({ name: '', description: '', difficulty: 'easy', regionId: '', reminderTime: '' });
    await loadAll();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await api.delete(`/quests/${deleteTarget.id}`);
    setDeleteTarget(null);
    await loadAll();
  };

  const filtered = quests.filter((q) => {
    const matchesSearch =
      !search ||
      q.name.toLowerCase().includes(search.toLowerCase()) ||
      (q.description || '').toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (statusFilter === 'active_all') return q.status !== 'completed';
    return q.status === statusFilter;
  });

  const formatDuration = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderQuestCard = (q) => (
    <StaggerItem key={q.id}>
      <SpotlightCard
        variant={q.quest_type === 'daily_main' ? 'glow' : 'default'}
        beam={q.quest_type === 'daily_main'}
        tilt
        style={{
          padding: '15px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          height: '100%',
          opacity: q.status === 'completed' ? 0.72 : 1,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <span className="sys-badge">{q.quest_type === 'daily_main' ? 'Daily Main' : q.quest_type === 'daily_secondary' ? 'Daily Secondary' : q.quest_type === 'side' ? 'Side Quest' : q.quest_type}</span>
            <span className="sys-badge">{q.difficulty}</span>
            <span className="sys-badge sys-badge--gold">+{q.xp_reward} XP</span>
            {q.recurrence_frequency && <span className="sys-badge sys-badge--purple">{q.recurrence_frequency}</span>}
            {q.status === 'paused' && <span className="sys-badge sys-badge--warning">PAUSED</span>}
            {q.status === 'completed' && <span className="sys-badge sys-badge--success">COMPLETED</span>}
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
            {q.actual_minutes || 0}/{q.estimated_minutes}m
          </span>
        </div>

        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem' }}>{q.name}</div>
          {q.description && (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
              {q.description}
            </div>
          )}
          {q.realm_name && <div className="system-eyebrow" style={{ marginTop: '5px' }}>Realm: {q.realm_name}</div>}
          {q.due_date && <div style={{ marginTop: 5, fontSize: '.75rem', color: 'var(--gold)' }}>Due {new Date(q.due_date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} IST</div>}
          <select className="sys-select" aria-label={`Assign ${q.name} to realm`} value={q.region_id || ''} onChange={async (event) => { try { await api.patch(`/quests/${q.id}`, { regionId: event.target.value || null }); await loadAll(); } catch (error) { pushToast({ tone: 'warn', title: 'Could Not Move Quest', message: error.message }); } }} style={{ marginTop: 7, maxWidth: 260, fontSize: '.72rem' }}>
            <option value="">No realm assigned</option>{regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: 'auto' }}>
          {q.status !== 'completed' && (
            <ShimmerButton onClick={() => completeQuest(q)} style={{ padding: '6px 12px', fontSize: '0.82rem' }}>
              <CheckCircle2 size={14} /> Complete
            </ShimmerButton>
          )}
          {q.status !== 'completed' && !activeTimer && (
            <button type="button" className="sys-btn" onClick={() => startTimerForQuest(q)} style={{ padding: '6px 10px', fontSize: '0.82rem' }}>
              <Play size={14} /> Timer
            </button>
          )}
          <label className="sys-btn sys-btn--ghost" style={{ padding: '6px 10px', fontSize: '0.82rem', cursor: 'pointer' }}>
            <Upload size={14} /> Evidence
            <input
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => uploadQuestEvidence(q.id, e.target.files?.[0])}
            />
          </label>
          <button
            type="button"
            className="sys-btn sys-btn--ghost"
            onClick={async () => {
              await api.post(`/quests/${q.id}/duplicate`, {});
              await loadAll();
            }}
            style={{ padding: '6px 9px' }}
            title="Duplicate Quest"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            className="sys-btn sys-btn--danger"
            onClick={() => setDeleteTarget(q)}
            style={{ padding: '6px 9px' }}
            title="Delete Quest"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </SpotlightCard>
    </StaggerItem>
  );

  const renderQuestSection = (title, type, entries) => (
    <section key={type} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <h2 className="system-title" style={{ margin: 0, fontSize: '1.02rem' }}>{title}</h2>
        <button type="button" className="sys-btn sys-btn--ghost" onClick={() => { setForm((prev) => ({ ...prev, questType: type, name: '', description: '', dueAt: '', reminderMinutes: '5' })); setQuestModalOpen(true); }}>
          <Plus size={14} /> Create {title}
        </button>
      </div>
      {entries.length ? <StaggerGrid className="grid-3" animationKey={dataReady ? 'loaded' : 'loading'}>{entries.map(renderQuestCard)}</StaggerGrid> : (
        <p style={{ margin: 0, padding: '12px 14px', border: '1px dashed var(--border-subtle)', borderRadius: 8, color: 'var(--text-secondary)', fontSize: '.82rem' }}>
          No {title.toLowerCase()} yet. Create one to add it to your board.
        </p>
      )}
    </section>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Active Timer Bar */}
      {activeTimer && (
        <HoloPanel variant="glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="system-eyebrow">Active Focus Timer</div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{activeTimer.title}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="system-title" style={{ fontSize: '1.6rem', color: 'var(--holo-blue)', fontFamily: 'var(--font-mono)' }}>
              {formatDuration(elapsedSec)}
            </span>
            <button type="button" className="sys-btn" onClick={pauseOrResumeTimer}>
              {activeTimer.status === 'running' ? <Pause size={16} /> : <Play size={16} />}
              {activeTimer.status === 'running' ? 'Pause' : 'Resume'}
            </button>
            <button type="button" className="sys-btn sys-btn--primary" onClick={stopTimer}>
              <Square size={15} /> Stop &amp; Log
            </button>
          </div>
        </HoloPanel>
      )}

      {/* Header & Filters */}
      <ScrollReveal preset="scaleIn" animationKey={dataReady ? 'loaded' : 'loading'}>
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div>
              <div className="system-eyebrow">
                <DecryptedText text="Holographic Mission Interface" />
              </div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem' }}>
                Quest Board &amp; Daily Discipline
              </h1>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="sys-btn" onClick={() => setHabitModalOpen(true)}>
                <Plus size={16} /> New Habit
              </button>
              <button type="button" className="sys-btn sys-btn--ghost" onClick={() => { setForm((prev) => ({ ...prev, questType: 'daily_secondary' })); setQuestModalOpen(true); }}>
                <Plus size={15} /> Daily Secondary
              </button>
              <button type="button" className="sys-btn sys-btn--ghost" onClick={() => { setForm((prev) => ({ ...prev, questType: 'side' })); setQuestModalOpen(true); }}>
                <Plus size={15} /> Side Quest
              </button>
              <ShimmerButton onClick={() => setQuestModalOpen(true)}>
                <Plus size={16} /> New Quest
              </ShimmerButton>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-secondary)' }} />
              <input
                className="sys-input"
                style={{ paddingLeft: '32px' }}
                placeholder="Search quests..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="sys-select"
              style={{ width: 'auto', minWidth: '160px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="active_all">Active &amp; Available</option>
              <option value="completed">Completed</option>
              <option value="paused">Paused</option>
              <option value="recovery_required">Recovery Required</option>
            </select>
            <button
              type="button"
              className={`sys-btn ${groupByCampaign ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
              onClick={() => setGroupByCampaign((v) => !v)}
            >
              Group by Campaign
            </button>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      {/* Habits Row */}
      <ScrollReveal preset="fadeUp" delay={0.04} animationKey={dataReady ? 'loaded' : 'loading'}>
        <HoloPanel>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Flame size={18} color="var(--warning)" />
            <h2 className="system-title" style={{ margin: 0, fontSize: '1.05rem' }}>
              Daily Habit Protocols
            </h2>
          </div>
          <div className="grid-3">
            {habits.map((h) => (
              <div
                key={h.id}
                style={{
                  padding: '12px',
                  borderRadius: '8px',
                  background: 'rgba(255,255,255,0.88)',
                  border: `1px solid ${h.completed_today ? 'var(--success)' : 'var(--border-subtle)'}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{h.name}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Streak: <strong style={{ color: 'var(--gold)' }}>{h.current_streak}d</strong> (Best {h.longest_streak}d)
                  </div>
                  <select className="sys-select" aria-label={`Assign ${h.name} to realm`} value={h.region_id || ''} onChange={async (event) => { await api.patch(`/habits/${h.id}`, { regionId: event.target.value || null }); await loadAll(); }} style={{ marginTop: 6, maxWidth: 220, fontSize: '.72rem' }}>
                    <option value="">No realm assigned</option>{regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
                  </select>
                  <div style={{ marginTop: 6, fontSize: '.72rem', color: 'var(--text-secondary)' }}>
                    {h.reminder_time ? `Reminder: ${h.reminder_time.slice(0, 5)} IST` : 'No timed reminder'}
                  </div>
                </div>
                <button
                  type="button"
                  className={`sys-btn ${h.completed_today ? 'sys-btn--ghost' : 'sys-btn--primary'}`}
                  disabled={h.completed_today}
                  onClick={() => checkInHabit(h)}
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  {h.completed_today ? 'Done' : 'Check In'}
                </button>
              </div>
            ))}
          </div>
        </HoloPanel>
      </ScrollReveal>

      {/* Quests Grid */}
      {groupByCampaign ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {campaigns.map((c) => {
            const list = filtered.filter((q) => q.campaign_id === c.id);
            if (!list.length) return null;
            return (
              <div key={c.id}>
                <div className="system-eyebrow" style={{ marginBottom: '8px' }}>
                  Campaign: {c.title}
                </div>
                <StaggerGrid className="grid-3" animationKey={dataReady ? 'loaded' : 'loading'}>{list.map(renderQuestCard)}</StaggerGrid>
              </div>
            );
          })}
          {filtered.some((q) => !q.campaign_id) && (
            <div>
              <div className="system-eyebrow" style={{ marginBottom: '8px' }}>
                Independent Side &amp; Daily Quests
              </div>
              <StaggerGrid className="grid-3" animationKey={dataReady ? 'loaded' : 'loading'}>{filtered.filter((q) => !q.campaign_id).map(renderQuestCard)}</StaggerGrid>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {renderQuestSection('Daily Main', 'daily_main', filtered.filter((q) => q.quest_type === 'daily_main'))}
          {renderQuestSection('Daily Secondary', 'daily_secondary', filtered.filter((q) => q.quest_type === 'daily_secondary'))}
          {renderQuestSection('Side Quests', 'side', filtered.filter((q) => q.quest_type === 'side'))}
          {filtered.some((q) => !['daily_main', 'daily_secondary', 'side'].includes(q.quest_type)) && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 className="system-title" style={{ margin: 0, fontSize: '1.02rem' }}>Other Missions</h2>
              <StaggerGrid className="grid-3" animationKey={dataReady ? 'loaded' : 'loading'}>{filtered.filter((q) => !['daily_main', 'daily_secondary', 'side'].includes(q.quest_type)).map(renderQuestCard)}</StaggerGrid>
            </section>
          )}
        </div>
      )}

      {/* Create Quest Modal */}
      <Modal open={questModalOpen} onClose={() => setQuestModalOpen(false)} title="Create New Quest" eyebrow="Mission Architect">
        <form onSubmit={createQuest} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            className="sys-input"
            placeholder="Quest Name (e.g., Ship PostgreSQL Indexing Benchmark)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <textarea
            className="sys-textarea"
            rows={2}
            placeholder="Clear completion criteria..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <div className="grid-2">
            <select className="sys-select" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
              {DIFFICULTIES.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
            <select className="sys-select" value={form.questType} onChange={(e) => setForm({ ...form, questType: e.target.value })}>
              <option value="daily_main">Daily Main</option>
              <option value="daily_secondary">Daily Secondary</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="side">Side Quest</option>
              <option value="story">Campaign Story</option>
            </select>
          </div>
          {!form.recurrenceFrequency ? (
            <div className="grid-2">
              <label style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>
                Deadline (IST)
                <input className="sys-input" type="datetime-local" min={toIstDateTimeInput()} value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
              </label>
              <label style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>
                Remind me
                <select className="sys-select" value={form.reminderMinutes} onChange={(e) => setForm({ ...form, reminderMinutes: e.target.value })}>
                  <option value="0">At the deadline</option>
                  <option value="5">5 minutes before</option>
                  <option value="10">10 minutes before</option>
                  <option value="15">15 minutes before</option>
                  <option value="30">30 minutes before</option>
                  <option value="60">1 hour before</option>
                </select>
              </label>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '.75rem', color: 'var(--text-secondary)' }}>One-time deadlines are available for non-recurring quests.</p>
          )}
          <div className="grid-2">
            <select className="sys-select" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Life Category (Optional)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select className="sys-select" value={form.campaignId} onChange={(e) => setForm({ ...form, campaignId: e.target.value })}>
              <option value="">Campaign (Optional)</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </div>
          <RealmSelect regions={regions} value={form.regionId} onChange={(regionId) => setForm({ ...form, regionId })} />
          <div className="grid-3">
            <input
              className="sys-input"
              type="number"
              min={5}
              max={600}
              value={form.estimatedMinutes}
              onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })}
              placeholder="Est. Minutes"
            />
            <select className="sys-select" value={form.primaryStat} onChange={(e) => setForm({ ...form, primaryStat: e.target.value })}>
              {STAT_META.map((s) => (
                <option key={s.key} value={s.key}>Primary: {s.label}</option>
              ))}
            </select>
            <select className="sys-select" value={form.recurrenceFrequency} onChange={(e) => setForm({ ...form, recurrenceFrequency: e.target.value })}>
              <option value="">One-Time</option>
              <option value="daily">Recurring Daily</option>
              <option value="weekly">Recurring Weekly</option>
              <option value="monthly">Recurring Monthly</option>
            </select>
          </div>
          <button type="submit" className="sys-btn sys-btn--primary">
            Deploy Quest
          </button>
        </form>
      </Modal>

      {/* Habit Modal */}
      <Modal open={habitModalOpen} onClose={() => setHabitModalOpen(false)} title="New Daily Habit" eyebrow="Discipline Protocol">
        <form onSubmit={createHabit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input
            className="sys-input"
            placeholder="Habit Name"
            value={habitForm.name}
            onChange={(e) => setHabitForm({ ...habitForm, name: e.target.value })}
            required
          />
          <select className="sys-select" value={habitForm.difficulty} onChange={(e) => setHabitForm({ ...habitForm, difficulty: e.target.value })}>
            <option value="trivial">Trivial</option>
            <option value="easy">Easy</option>
            <option value="normal">Normal</option>
            <option value="hard">Hard</option>
          </select>
          <label style={{ fontSize: '.82rem', color: 'var(--text-secondary)' }}>
            Daily reminder time (IST, optional)
            <input className="sys-input" type="time" value={habitForm.reminderTime} onChange={(e) => setHabitForm({ ...habitForm, reminderTime: e.target.value })} />
            <span style={{ display: 'block', marginTop: 4, fontSize: '.74rem' }}>Leave blank for a non-timed habit. Enable Browser Push in Settings to receive the reminder.</span>
          </label>
          <RealmSelect regions={regions} value={habitForm.regionId} onChange={(regionId) => setHabitForm({ ...habitForm, regionId })} />
          <button type="submit" className="sys-btn sys-btn--primary">Create Habit</button>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Archive Quest?" eyebrow="Confirmation Required" maxWidth={420}>
        <p style={{ color: 'var(--text-secondary)' }}>
          Are you sure you want to archive <strong>{deleteTarget?.name}</strong>? Completed XP history remains intact.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="sys-btn sys-btn--ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button type="button" className="sys-btn sys-btn--danger" onClick={confirmDelete}>Archive Quest</button>
        </div>
      </Modal>
    </div>
  );
}
