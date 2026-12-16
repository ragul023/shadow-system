import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Flame,
  Pencil,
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
import {
  DecryptedText,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../components/fx/index.js';

const WEEKDAY_OPTIONS = [
  { label: 'Mon', value: 1, full: 'Monday' }, { label: 'Tue', value: 2, full: 'Tuesday' },
  { label: 'Wed', value: 3, full: 'Wednesday' }, { label: 'Thu', value: 4, full: 'Thursday' },
  { label: 'Fri', value: 5, full: 'Friday' }, { label: 'Sat', value: 6, full: 'Saturday' },
  { label: 'Sun', value: 0, full: 'Sunday' },
];

function WeekdayPicker({ value = [], onChange, label = 'Choose weekdays' }) {
  return <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
    {WEEKDAY_OPTIONS.map((day) => {
      const selected = value.includes(day.value);
      return <button key={day.value} type="button" aria-label={`${day.full}${selected ? ', selected' : ''}`} aria-pressed={selected}
        onClick={() => onChange(selected ? value.filter((item) => item !== day.value) : [...value, day.value].sort((a, b) => a - b))}
        className={`sys-btn ${selected ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
        style={{ minWidth: 42, padding: '5px 9px', fontSize: '.72rem' }}>{day.label}</button>;
    })}
  </div>;
}

function currentIstWeekday() {
  const dateKey = istDateKey(new Date());
  return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}

function weekdaySummary(days = []) {
  const normalized = Array.isArray(days) ? days.map(Number) : [];
  return WEEKDAY_OPTIONS.filter((day) => normalized.includes(day.value)).map((day) => day.label).join(' · ');
}

function habitReminderTimes(habit) {
  if (Array.isArray(habit?.reminder_times) && habit.reminder_times.length) {
    return habit.reminder_times.map((time) => String(time).slice(0, 5)).sort();
  }
  return habit?.reminder_time ? [String(habit.reminder_time).slice(0, 5)] : [];
}

function compareByReminderTime(a, b, getTime) {
  const aTime = getTime(a);
  const bTime = getTime(b);
  if (aTime == null && bTime != null) return 1;
  if (aTime != null && bTime == null) return -1;
  if (aTime != null && bTime != null && aTime !== bTime) return aTime < bTime ? -1 : 1;
  return String(a.name || '').localeCompare(String(b.name || ''));
}

function questReminderTimestamp(quest) {
  const dueAt = quest.due_date || quest.recurrence_next_due_at;
  if (!dueAt) return null;
  const timestamp = new Date(dueAt).getTime();
  if (!Number.isFinite(timestamp)) return null;
  return timestamp - Number(quest.reminder_minutes || 0) * 60_000;
}

function habitReminderSortTime(habit) {
  const firstTime = habitReminderTimes(habit)[0];
  if (!firstTime) return null;
  const [hours, minutes] = firstTime.split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : null;
}

function ReminderTimesEditor({ value = [], onChange }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
    {value.map((time, index) => <div key={`reminder-${index}`} style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
      <input className="sys-input" type="time" value={time} aria-label={`Reminder time ${index + 1}`} onChange={(event) => onChange(value.map((current, currentIndex) => currentIndex === index ? event.target.value : current))} />
      <button type="button" className="sys-btn sys-btn--ghost" aria-label={`Remove reminder ${index + 1}`} title="Remove reminder" onClick={() => onChange(value.filter((_, currentIndex) => currentIndex !== index))} style={{ padding: '7px 9px' }}><Trash2 size={14} /></button>
    </div>)}
    {value.length < 10 && <button type="button" className="sys-btn sys-btn--ghost" onClick={() => onChange([...value, ''])} style={{ alignSelf: 'flex-start', padding: '6px 9px', fontSize: '.75rem' }}><Plus size={14} /> Add reminder time</button>}
  </div>;
}

function RealmMultiPicker({ regions = [], value = [], onChange, label = 'Assign to realms' }) {
  const selected = new Set(value.map(String));
  return <fieldset style={{ border: '1px solid var(--border-subtle)', borderRadius: 9, padding: '8px 10px', margin: 0 }}>
    <legend style={{ padding: '0 5px', color: 'var(--text-secondary)', fontSize: '.76rem' }}>{label}</legend>
    <div style={{ maxHeight: 120, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {regions.map((region) => {
        const checked = selected.has(String(region.id));
        return <label key={region.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 8px', borderRadius: 7, background: checked ? 'rgba(225,6,0,.09)' : 'rgba(0,0,0,.035)', fontSize: '.74rem', color: 'var(--text-primary)' }}>
          <input type="checkbox" checked={checked} onChange={() => onChange(checked ? value.filter((id) => String(id) !== String(region.id)) : [...value, region.id])} />
          {region.name}
        </label>;
      })}
      {!regions.length && <span style={{ color: 'var(--text-secondary)', fontSize: '.74rem' }}>No realms available yet.</span>}
    </div>
  </fieldset>;
}

function assignedRealmIds(item) {
  const ids = item?.realm_ids ?? item?.region_ids;
  return Array.isArray(ids) && ids.length ? ids.map(String) : (item?.region_id ? [String(item.region_id)] : []);
}

function assignedRealmNames(item) {
  return Array.isArray(item?.realm_names) ? item.realm_names : (item?.realm_name ? [item.realm_name] : []);
}

function istDateKey(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value));
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

function formatIstDate(value) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
    ? new Date(`${value}T12:00:00+05:30`)
    : new Date(value);
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }).format(date);
}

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
  const [realmFilter, setRealmFilter] = useState('all');
  const [groupByCampaign, setGroupByCampaign] = useState(false);

  const [questModalOpen, setQuestModalOpen] = useState(false);
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', description: '', regionIds: [], daysOfWeek: [], reminderTimes: [] });
  const [planImportOpen, setPlanImportOpen] = useState(false);
  const [planJson, setPlanJson] = useState('');
  const [planImporting, setPlanImporting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    categoryId: '',
    regionIds: [],
    campaignId: '',
    questType: 'side',
    difficulty: 'normal',
    estimatedMinutes: 30,
    primaryStat: 'focus',
    secondaryStat: 'discipline',
    recurrenceFrequency: '',
    recurrenceGap: '1',
    recurrenceDaysOfWeek: [],
    dueAt: '',
    reminderMinutes: '5',
  });
  const [habitForm, setHabitForm] = useState({ name: '', description: '', difficulty: 'easy', regionIds: [], reminderTimes: [], restDays: '0', daysOfWeek: [] });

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
    if (form.recurrenceFrequency === 'weekly' && form.recurrenceDaysOfWeek.length === 0) {
      pushToast({ tone: 'warn', title: 'Choose Training Days', message: 'Select at least one weekday for this weekly quest.' });
      return;
    }
    const payload = {
      name: form.name,
      description: form.description,
      categoryId: form.categoryId || null,
      regionIds: form.regionIds,
      campaignId: form.campaignId || null,
      questType: form.questType,
      difficulty: form.difficulty,
      dueDate: (!form.recurrenceFrequency || form.recurrenceFrequency === 'custom')
        ? istDateTimeInputToIso(form.dueAt) : null,
      reminderMinutes: (!form.recurrenceFrequency || form.recurrenceFrequency === 'custom') && form.dueAt
        ? Number(form.reminderMinutes) : null,
      estimatedMinutes: Number(form.estimatedMinutes || 30),
      statRewards: { [form.primaryStat]: 0.6, [form.secondaryStat]: 0.4 },
      recurrence: form.recurrenceFrequency ? {
        frequency: form.recurrenceFrequency,
        intervalCount: form.recurrenceFrequency === 'custom' ? Number(form.recurrenceGap) : 1,
        daysOfWeek: form.recurrenceFrequency === 'weekly' ? form.recurrenceDaysOfWeek : [],
      } : null,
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
      setForm((prev) => ({ ...prev, name: '', description: '', dueAt: '', reminderMinutes: '5', recurrenceFrequency: '', recurrenceDaysOfWeek: [] }));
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
      if (res.realmAllocations?.length > 1) {
        const breakdown = res.realmAllocations.slice(0, 3).map((share) => {
          const realmName = regions.find((realm) => realm.id === share.regionId)?.name || 'Realm';
          return `${realmName}: ${share.xpAmount} XP / ${share.coinsAmount} coins`;
        });
        const more = res.realmAllocations.length > 3 ? ` + ${res.realmAllocations.length - 3} more` : '';
        pushToast({ tone: 'blue', title: 'Reward Split Across Realms', message: `${breakdown.join(' · ')}${more}` });
      }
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
      if (res.realmAllocations?.length > 1) {
        const breakdown = res.realmAllocations.slice(0, 3).map((share) => {
          const realmName = regions.find((realm) => realm.id === share.regionId)?.name || 'Realm';
          return `${realmName}: ${share.xpAmount} XP / ${share.coinsAmount} coins`;
        });
        const more = res.realmAllocations.length > 3 ? ` + ${res.realmAllocations.length - 3} more` : '';
        pushToast({ tone: 'blue', title: 'Reward Split Across Realms', message: `${breakdown.join(' · ')}${more}` });
      }
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Habit Notice', message: err.message });
    }
  };

  const createHabit = async (e) => {
    e.preventDefault();
    await api.post('/habits', { ...habitForm, daysOfWeek: habitForm.daysOfWeek, restDays: Number(habitForm.daysOfWeek.length ? 0 : habitForm.restDays || 0), reminderTimes: habitForm.reminderTimes.filter(Boolean) });
    setHabitModalOpen(false);
    setHabitForm({ name: '', description: '', difficulty: 'easy', regionIds: [], reminderTimes: [], restDays: '0', daysOfWeek: [] });
    await loadAll();
  };

  const openEditor = (type, item) => {
    setEditTarget({ type, item });
    setEditForm({
      name: item.name || '',
      description: item.description || '',
      regionIds: assignedRealmIds(item),
      daysOfWeek: type === 'habit'
        ? (Array.isArray(item.days_of_week) ? item.days_of_week.map(Number) : [])
        : (Array.isArray(item.recurrence_days_of_week) ? item.recurrence_days_of_week.map(Number) : []),
      reminderTimes: type === 'habit' ? habitReminderTimes(item) : [],
    });
  };

  const saveEditedItem = async (event) => {
    event.preventDefault();
    if (!editTarget) return;
    try {
      if (editTarget.type === 'quest') {
        const payload = { name: editForm.name, description: editForm.description, regionIds: editForm.regionIds };
        if (editTarget.item.recurrence_frequency === 'weekly') {
          if (!editForm.daysOfWeek.length) {
            pushToast({ tone: 'warn', title: 'Choose Training Days', message: 'A weekly quest needs at least one scheduled weekday.' });
            return;
          }
          payload.recurrence = {
            frequency: 'weekly',
            intervalCount: Number(editTarget.item.recurrence_interval_count || 1),
            daysOfWeek: editForm.daysOfWeek,
          };
        }
        await api.patch(`/quests/${editTarget.item.id}`, payload);
      } else {
        await api.patch(`/habits/${editTarget.item.id}`, {
          name: editForm.name,
          description: editForm.description,
          regionIds: editForm.regionIds,
          daysOfWeek: editForm.daysOfWeek,
          reminderTimes: editForm.reminderTimes.filter(Boolean),
        });
      }
      setEditTarget(null);
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Save Changes', message: error.message });
    }
  };

  const readPlanFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 750_000) {
      pushToast({ tone: 'warn', title: 'File Too Large', message: 'Choose a JSON plan smaller than 750 KB.' });
      return;
    }
    setPlanJson(await file.text());
  };

  const importPlan = async (event) => {
    event.preventDefault();
    setPlanImporting(true);
    try {
      const cleaned = planJson.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      const plan = JSON.parse(cleaned);
      if (!plan || Array.isArray(plan) || typeof plan !== 'object') throw new Error('The file must contain a JSON object.');
      const result = await api.post('/quests/import-plan', plan);
      setPlanImportOpen(false);
      setPlanJson('');
      pushToast({ tone: 'blue', title: 'Plan Imported', message: `${result.questCount} quests and ${result.habitCount} habits added. No rewards were granted.` });
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Import Failed', message: error instanceof SyntaxError ? 'The JSON is malformed. Check commas, quotes, and brackets.' : error.message });
    } finally {
      setPlanImporting(false);
    }
  };

  const downloadPlanTemplate = () => {
    const blob = new Blob([JSON.stringify({ quests: [], habits: [] }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bleach-quest-habit-plan.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await api.delete(`/${deleteTarget.kind === 'habit' ? 'habits' : 'quests'}/${deleteTarget.item.id}`);
    setDeleteTarget(null);
    await loadAll();
  };

  const filtered = quests.filter((q) => {
    const questRealmIds = assignedRealmIds(q);
    const matchesRealm = realmFilter === 'all'
      || (realmFilter === 'unassigned' ? questRealmIds.length === 0 : questRealmIds.includes(String(realmFilter)));
    if (!matchesRealm) return false;
    const matchesSearch =
      !search ||
      q.name.toLowerCase().includes(search.toLowerCase()) ||
      (q.description || '').toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (q.recurrence_frequency === 'weekly' && Array.isArray(q.recurrence_days_of_week)
      && q.recurrence_days_of_week.length > 0
      && !q.recurrence_days_of_week.map(Number).includes(currentIstWeekday())) return false;
    if (q.recurrence_frequency === 'custom' && q.recurrence_next_due_at
      && istDateKey(q.recurrence_next_due_at) > istDateKey(new Date())) return false;
    if (statusFilter === 'active_all') return q.status !== 'completed';
    return q.status === statusFilter;
  }).sort((a, b) => compareByReminderTime(a, b, questReminderTimestamp));
  const realmFilteredHabits = habits.filter((habit) => {
    const realmIds = assignedRealmIds(habit);
    return realmFilter === 'all' || (realmFilter === 'unassigned' ? realmIds.length === 0 : realmIds.includes(String(realmFilter)));
  }).sort((a, b) => compareByReminderTime(a, b, habitReminderSortTime));
  const dueHabits = realmFilteredHabits.filter((habit) => habit.is_due);
  const upcomingHabits = realmFilteredHabits.filter((habit) => !habit.is_due);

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
            {q.recurrence_frequency && <span className="sys-badge sys-badge--purple">{q.recurrence_frequency === 'weekly' && q.recurrence_days_of_week?.length
              ? weekdaySummary(q.recurrence_days_of_week)
              : q.recurrence_frequency === 'custom'
              ? `Every ${Number(q.recurrence_interval_count || 1) + 1} days`
              : `Recurring ${q.recurrence_frequency}`}</span>}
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
          {assignedRealmNames(q).length > 0 && <div className="system-eyebrow" style={{ marginTop: '5px' }}>Realms: {assignedRealmNames(q).join(', ')}</div>}
          {q.due_date && <div style={{ marginTop: 5, fontSize: '.75rem', color: 'var(--gold)' }}>Due {new Date(q.due_date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} IST</div>}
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
          <button type="button" className="sys-btn sys-btn--ghost" aria-label={`Edit ${q.name}`} title="Edit quest" onClick={() => openEditor('quest', q)} style={{ padding: '6px 9px' }}>
            <Pencil size={14} />
          </button>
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
            onClick={() => setDeleteTarget({ kind: 'quest', item: q })}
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
              <button type="button" className="sys-btn sys-btn--ghost" onClick={() => setPlanImportOpen(true)}>
                <Upload size={15} /> Import JSON
              </button>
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
              aria-label="Filter quests by realm"
              value={realmFilter}
              onChange={(e) => setRealmFilter(e.target.value)}
            >
              <option value="all">All Realms</option>
              <option value="unassigned">Unassigned</option>
              {regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
            </select>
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
            {dueHabits.map((h) => (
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
                    {Number(h.rest_days || 0) > 0 ? <>Streak: <strong style={{ color: 'var(--gold)' }}>{h.current_streak} check-ins</strong> (Best {h.longest_streak})</> : <>Streak: <strong style={{ color: 'var(--gold)' }}>{h.current_streak}d</strong> (Best {h.longest_streak}d)</>}
                  </div>
                  <div style={{ marginTop: 4, fontSize: '.72rem', color: 'var(--text-secondary)' }}>
                    {h.days_of_week?.length ? `Scheduled: ${weekdaySummary(h.days_of_week)}` : Number(h.rest_days || 0) === 0 ? 'Every day' : `Every ${Number(h.rest_days) + 1} days · ${h.rest_days} rest day${Number(h.rest_days) === 1 ? '' : 's'}`}
                  </div>
                  {assignedRealmNames(h).length > 0 && <div style={{ marginTop: 4, fontSize: '.72rem', color: 'var(--text-secondary)' }}>Realms: {assignedRealmNames(h).join(', ')}</div>}
                  <div style={{ marginTop: 6, fontSize: '.72rem', color: 'var(--text-secondary)' }}>
                    {habitReminderTimes(h).length ? `Reminders: ${habitReminderTimes(h).join(', ')} IST` : 'No timed reminder'}
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-end' }}>
                  <button type="button" className="sys-btn sys-btn--ghost" aria-label={`Edit ${h.name}`} title="Edit habit" onClick={() => openEditor('habit', h)} style={{ padding: '6px 8px' }}><Pencil size={14} /></button>
                  <button type="button" className="sys-btn sys-btn--danger" aria-label={`Delete ${h.name}`} title="Delete habit" onClick={() => setDeleteTarget({ kind: 'habit', item: h })} style={{ padding: '6px 8px' }}><Trash2 size={14} /></button>
                  <button
                    type="button"
                    className={`sys-btn ${h.completed_today ? 'sys-btn--ghost' : 'sys-btn--primary'}`}
                    disabled={h.completed_today}
                    onClick={() => checkInHabit(h)}
                    style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                  >{h.completed_today ? 'Done' : 'Check In'}</button>
                </div>
              </div>
            ))}
            {dueHabits.length === 0 && <p style={{ gridColumn: '1 / -1', margin: 0, color: 'var(--text-secondary)', fontSize: '.82rem' }}>
              No habits are due in this realm filter today.
            </p>}
          </div>
          {upcomingHabits.length > 0 && <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 9, background: 'rgba(18,28,45,.04)', border: '1px solid var(--border-subtle)' }}>
            <div className="system-eyebrow" style={{ marginBottom: 6 }}>Resting until scheduled day</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
              {upcomingHabits.map((habit) => <span key={habit.id} className="sys-badge">
                {habit.name} · {formatIstDate(habit.next_due_date)}
              </span>)}
            </div>
          </div>}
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

      {/* Model-generated plan JSON import */}
      <Modal open={planImportOpen} onClose={() => setPlanImportOpen(false)} title="Import Quest & Habit Plan" eyebrow="JSON Plan Import" maxWidth={760}>
        <form onSubmit={importPlan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '.78rem' }}>Paste model output or load a .json file. The import is all-or-nothing.</span>
            <div style={{ display: 'flex', gap: 7 }}>
              <label className="sys-btn sys-btn--ghost" style={{ padding: '6px 9px', cursor: 'pointer', fontSize: '.75rem' }}>
                <Upload size={14} /> Choose JSON file
                <input type="file" accept=".json,application/json" onChange={readPlanFile} style={{ display: 'none' }} />
              </label>
              <button type="button" className="sys-btn sys-btn--ghost" onClick={downloadPlanTemplate} style={{ padding: '6px 9px', fontSize: '.75rem' }}>
                <Download size={14} /> Template
              </button>
            </div>
          </div>
          <textarea
            className="sys-textarea"
            rows={16}
            spellCheck={false}
            value={planJson}
            onChange={(event) => setPlanJson(event.target.value)}
            placeholder={'{\n  "quests": [],\n  "habits": []\n}'}
            style={{ fontFamily: 'var(--font-mono)', fontSize: '.76rem', lineHeight: 1.5 }}
            aria-label="Quest and habit plan JSON"
          />
          <div style={{ padding: '9px 11px', borderRadius: 8, background: 'rgba(0,0,0,.035)', color: 'var(--text-secondary)', fontSize: '.74rem', lineHeight: 1.55 }}>
            Use <code>quests</code> and <code>habits</code> arrays. Assign realms with their exact UUIDs in <code>regionIds</code>. Weekly schedules use weekday numbers (Sun 0 through Sat 6); habit reminders use 24-hour IST times. XP and coins are not imported or granted; normal rewards apply when you complete each item.
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="sys-btn sys-btn--ghost" onClick={() => setPlanImportOpen(false)}>Cancel</button>
            <button type="submit" className="sys-btn sys-btn--primary" disabled={planImporting || !planJson.trim()}>{planImporting ? 'Importing…' : 'Import plan'}</button>
          </div>
        </form>
      </Modal>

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
          {(!form.recurrenceFrequency || form.recurrenceFrequency === 'custom') ? <div className="grid-2">
            <label style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>
              {form.recurrenceFrequency ? 'First due date & time (IST)' : 'Deadline (IST)'}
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
          </div> : <p style={{ margin: 0, fontSize: '.75rem', color: 'var(--text-secondary)' }}>One-time deadlines and reminders are available for one-time quests and quests with rest-day schedules.</p>}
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
          <RealmMultiPicker regions={regions} value={form.regionIds} onChange={(regionIds) => setForm((prev) => ({ ...prev, regionIds }))} />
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
                <option key={s.key} value={s.key}>Primary: {s.label} ({s.meaning})</option>
              ))}
            </select>
            <select className="sys-select" value={form.recurrenceFrequency} onChange={(e) => setForm({ ...form, recurrenceFrequency: e.target.value })}>
              <option value="">One-Time</option>
              <option value="daily">Recurring Daily</option>
              <option value="weekly">Selected Weekdays</option>
              <option value="monthly">Recurring Monthly</option>
              <option value="custom">Repeat with rest days</option>
            </select>
          </div>
          {form.recurrenceFrequency === 'weekly' && <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>Repeat on weekdays</span>
            <WeekdayPicker value={form.recurrenceDaysOfWeek} onChange={(daysOfWeek) => setForm((prev) => ({ ...prev, recurrenceDaysOfWeek: daysOfWeek }))} label="Quest weekdays" />
            <span style={{ fontSize: '.72rem', color: 'var(--text-secondary)' }}>This quest appears on each selected weekday and can be completed once per scheduled day.</span>
          </div>}
          {form.recurrenceFrequency === 'custom' && <label style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>
            Rest days between appearances
            <input className="sys-input" type="number" min="1" max="90" value={form.recurrenceGap} onChange={(e) => setForm({ ...form, recurrenceGap: e.target.value })} />
            <span style={{ display: 'block', marginTop: 4, fontSize: '.74rem' }}>One rest day means the quest appears Monday, then Wednesday. Its reminder follows each scheduled date.</span>
          </label>}
          <button type="submit" className="sys-btn sys-btn--primary">
            Deploy Quest
          </button>
        </form>
      </Modal>

      {/* Habit Modal */}
      <Modal open={habitModalOpen} onClose={() => setHabitModalOpen(false)} title="New Habit Plan" eyebrow="Discipline Protocol">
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
            Reminder times (IST, optional)
            <ReminderTimesEditor value={habitForm.reminderTimes} onChange={(reminderTimes) => setHabitForm((prev) => ({ ...prev, reminderTimes }))} />
            <span style={{ display: 'block', marginTop: 4, fontSize: '.74rem' }}>On scheduled weekdays, enable Browser Push in Settings to receive these reminders.</span>
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span style={{ fontSize: '.82rem', color: 'var(--text-secondary)' }}>Weekly plan · choose one or more days</span>
            <WeekdayPicker value={habitForm.daysOfWeek} onChange={(daysOfWeek) => setHabitForm((prev) => ({ ...prev, daysOfWeek }))} label="Habit weekdays" />
            <span style={{ fontSize: '.74rem', color: 'var(--text-secondary)' }}>Leave every day unselected to keep this habit due daily. Scheduled habits only appear on selected weekdays.</span>
          </div>
          <RealmMultiPicker regions={regions} value={habitForm.regionIds} onChange={(regionIds) => setHabitForm((prev) => ({ ...prev, regionIds }))} />
          <button type="submit" className="sys-btn sys-btn--primary">Create Habit</button>
        </form>
      </Modal>

      {/* Compact editor for existing quests and habits */}
      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title={editTarget?.type === 'habit' ? 'Edit Habit' : 'Edit Quest'} eyebrow="Quick Edit" maxWidth={480}>
        <form onSubmit={saveEditedItem} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="sys-input" value={editForm.name} onChange={(event) => setEditForm((prev) => ({ ...prev, name: event.target.value }))} minLength={2} maxLength={editTarget?.type === 'habit' ? 160 : 200} required aria-label="Name" />
          <textarea className="sys-textarea" rows={2} value={editForm.description} onChange={(event) => setEditForm((prev) => ({ ...prev, description: event.target.value }))} maxLength={editTarget?.type === 'habit' ? 600 : 2000} placeholder="Description" aria-label="Description" />
          <RealmMultiPicker regions={regions} value={editForm.regionIds} onChange={(regionIds) => setEditForm((prev) => ({ ...prev, regionIds }))} />
          {editTarget?.type === 'habit' && <>
            <div style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>Scheduled weekdays</div>
            <WeekdayPicker value={editForm.daysOfWeek} onChange={(daysOfWeek) => setEditForm((prev) => ({ ...prev, daysOfWeek }))} label="Edit habit weekdays" />
            <div style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>Reminder times (IST)</div>
            <ReminderTimesEditor value={editForm.reminderTimes} onChange={(reminderTimes) => setEditForm((prev) => ({ ...prev, reminderTimes }))} />
          </>}
          {editTarget?.type === 'quest' && editTarget.item.recurrence_frequency === 'weekly' && <>
            <div style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>Scheduled weekdays</div>
            <WeekdayPicker value={editForm.daysOfWeek} onChange={(daysOfWeek) => setEditForm((prev) => ({ ...prev, daysOfWeek }))} label="Edit quest weekdays" />
          </>}
          <button type="submit" className="sys-btn sys-btn--primary">Save changes</button>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title={`Delete ${deleteTarget?.kind === 'habit' ? 'habit' : 'quest'}?`} eyebrow="Confirmation Required" maxWidth={420}>
        <p style={{ color: 'var(--text-secondary)' }}>
          Are you sure you want to delete <strong>{deleteTarget?.item?.name}</strong>? Earned rewards and completion history remain intact.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="sys-btn sys-btn--ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button type="button" className="sys-btn sys-btn--danger" onClick={confirmDelete}>Delete</button>
        </div>
      </Modal>
    </div>
  );
}
