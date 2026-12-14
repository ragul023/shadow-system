import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, Edit3, Flag, Plus, ScrollText, Target, Trash2 } from 'lucide-react';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { istDateTimeInputToIso, toIstDateTimeInput } from '../services/istDateTime.js';
import { GlowProgressBar } from '../components/common/GlowProgressBar.jsx';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { RealmSelect } from '../components/realms/RealmSelect.jsx';
import { DecryptedText, ScrollReveal, ShimmerButton, SpotlightCard, TracingBeamTimeline } from '../components/fx/index.js';

const blankMission = () => ({ title: '', description: '', regionId: '' });
const blankChapter = () => ({
  title: '',
  description: '',
  completionCondition: '',
  durationChoice: '168',
  customHours: '48',
  missions: [blankMission()],
});
const blankCampaign = () => ({
  title: '', description: '', storyEnabled: true, goalId: '', categoryId: '', regionId: '', difficulty: 'hard', chapters: [blankChapter()],
});

function durationHours(chapter) {
  return chapter.durationChoice === 'custom' ? Number(chapter.customHours) : Number(chapter.durationChoice || 168);
}

function durationName(hours) {
  const value = Number(hours || 168);
  if (value === 24) return '24 hours';
  if (value === 168) return '7 days';
  if (value % 24 === 0) return `${value / 24} days`;
  return `${value} hours`;
}

function remainingTime(chapter, now) {
  if (!chapter.operation_expires_at || chapter.status !== 'in_progress') return 'Timer starts with operation';
  const remaining = new Date(chapter.operation_expires_at).getTime() - now;
  if (remaining <= 0) return 'Operation expired';
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const days = Math.floor(hours / 24);
  return days ? `${days}d ${hours % 24}h remaining` : `${hours}h ${minutes}m remaining`;
}

function formatIstDeadline(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
}

export function CampaignsPage() {
  const { refreshHunter, handleRewardFeedback, pushToast } = useHunter();
  const [goals, setGoals] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [categories, setCategories] = useState([]);
  const [regions, setRegions] = useState([]);
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [campaignForm, setCampaignForm] = useState(blankCampaign);
  const [campaignEdit, setCampaignEdit] = useState(null);
  const [chapterEdit, setChapterEdit] = useState(null);
  const [missionEdit, setMissionEdit] = useState(null);
  const [newMissionChapter, setNewMissionChapter] = useState(null);
  const [missionDraft, setMissionDraft] = useState(blankMission());
  const [now, setNow] = useState(Date.now());
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalForm, setGoalForm] = useState({
    title: '', description: '', horizon: 'quarterly', categoryId: '', regionId: '', dueAt: '', reminderMinutes: '10',
    milestone1: '', milestone1DueAt: '', milestone2: '', milestone2DueAt: '',
  });

  const loadAll = async () => {
    try {
      const [g, c, cat, realmList] = await Promise.all([api.get('/goals'), api.get('/campaigns'), api.get('/categories'), api.get('/world')]);
      setGoals(g || []);
      setCampaigns(c || []);
      setCategories(cat || []);
      setRegions(realmList || []);
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Load Campaigns', message: error.message });
    }
  };

  useEffect(() => { loadAll(); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const createGoal = async (e) => {
    e.preventDefault();
    const milestones = [1, 2].map((number) => ({
      title: goalForm[`milestone${number}`].trim(),
      dueAt: istDateTimeInputToIso(goalForm[`milestone${number}DueAt`]),
      reminderMinutes: 10,
      xpReward: 300,
    })).filter((milestone) => milestone.title);
    try {
      await api.post('/goals', {
        title: goalForm.title, description: goalForm.description, horizon: goalForm.horizon,
        categoryId: goalForm.categoryId || null, milestones,
        regionId: goalForm.regionId || null,
        dueAt: istDateTimeInputToIso(goalForm.dueAt),
        reminderMinutes: goalForm.dueAt ? Number(goalForm.reminderMinutes) : null,
      });
      setGoalOpen(false);
      setGoalForm({ title: '', description: '', horizon: 'quarterly', categoryId: '', regionId: '', dueAt: '', reminderMinutes: '10', milestone1: '', milestone1DueAt: '', milestone2: '', milestone2DueAt: '' });
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Create Goal', message: error.message });
    }
  };

  const createCampaign = async (e) => {
    e.preventDefault();
    const payload = {
      title: campaignForm.title,
      description: campaignForm.description,
      storyEnabled: campaignForm.storyEnabled,
      goalId: campaignForm.goalId || null,
      categoryId: campaignForm.categoryId || null,
      regionId: campaignForm.regionId || null,
      difficulty: campaignForm.difficulty,
      chapters: campaignForm.chapters.map((chapter) => ({
        title: chapter.title,
        description: chapter.description,
        completionCondition: chapter.completionCondition,
        durationHours: durationHours(chapter),
        missions: chapter.missions.filter((mission) => mission.title.trim()).map((mission) => ({
          title: mission.title.trim(), description: mission.description,
          regionId: mission.regionId || campaignForm.regionId || null,
        })),
      })),
    };
    if (payload.chapters.some((chapter) => chapter.missions.length === 0)) {
      pushToast({ tone: 'warn', title: 'Add a Real-Life Mission', message: 'Every chapter needs at least one mission.' });
      return;
    }
    try {
      await api.post('/campaigns', payload);
      setCampaignOpen(false);
      setCampaignForm(blankCampaign());
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Create Campaign', message: error.message });
    }
  };

  const saveCampaign = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/campaigns/${campaignEdit.id}`, { ...campaignEdit.form, regionId: campaignEdit.form.regionId || null });
      setCampaignEdit(null);
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Save Campaign', message: error.message });
    }
  };

  const saveChapter = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/campaigns/chapters/${chapterEdit.id}`, {
        title: chapterEdit.title,
        description: chapterEdit.description,
        completionCondition: chapterEdit.completion_condition,
        durationHours: Number(chapterEdit.operation_duration_hours),
      });
      setChapterEdit(null);
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Save Chapter', message: error.message });
    }
  };

  const startOperation = async (chapter) => {
    try {
      await api.post(`/campaigns/chapters/${chapter.id}/start`, {});
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Start Operation', message: error.message });
    }
  };

  const completeOperation = async (chapter) => {
    try {
      await api.post(`/campaigns/chapters/${chapter.id}/complete`, {});
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Operation Not Complete', message: error.message });
    }
  };

  const updateMission = async (mission, patch) => {
    try {
      await api.patch(`/campaigns/missions/${mission.id}`, patch);
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Update Mission', message: error.message });
    }
  };

  const saveMission = async (e) => {
    e.preventDefault();
    await updateMission(missionEdit, { title: missionEdit.title, description: missionEdit.description, regionId: missionEdit.region_id || null });
    setMissionEdit(null);
  };

  const addMission = async (e) => {
    e.preventDefault();
    try {
      const parentRegionId = campaigns.find((campaign) => campaign.id === newMissionChapter.campaign_id)?.region_id;
      await api.post(`/campaigns/chapters/${newMissionChapter.id}/missions`, { ...missionDraft, regionId: missionDraft.regionId || parentRegionId || null });
      setNewMissionChapter(null);
      setMissionDraft(blankMission());
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Add Mission', message: error.message });
    }
  };

  const deleteMission = async (mission) => {
    try {
      await api.delete(`/campaigns/missions/${mission.id}`);
      await loadAll();
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Remove Mission', message: error.message });
    }
  };

  const completeMilestone = async (milestoneId) => {
    try {
      const result = await api.post(`/goals/milestones/${milestoneId}/complete`, {});
      handleRewardFeedback(result.reward);
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Notice', message: error.message });
    }
  };

  const editCampaign = (campaign) => setCampaignEdit({
    id: campaign.id,
    form: { title: campaign.title, description: campaign.description || '', storyEnabled: campaign.story_enabled, difficulty: campaign.difficulty, regionId: campaign.region_id || '' },
  });

  const addBuilderChapter = () => setCampaignForm((prev) => ({ ...prev, chapters: [...prev.chapters, blankChapter()] }));
  const updateBuilderChapter = (index, patch) => setCampaignForm((prev) => ({
    ...prev, chapters: prev.chapters.map((chapter, i) => i === index ? { ...chapter, ...patch } : chapter),
  }));
  const updateBuilderMission = (chapterIndex, missionIndex, patch) => setCampaignForm((prev) => ({
    ...prev,
    chapters: prev.chapters.map((chapter, i) => i !== chapterIndex ? chapter : ({
      ...chapter,
      missions: chapter.missions.map((mission, j) => j === missionIndex ? { ...mission, ...patch } : mission),
    })),
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div className="system-eyebrow"><DecryptedText text="Story Arcs & Timed Operations" /></div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem' }}>Campaigns</h1>
              <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                Write your own story or run a no-story operation. Every chapter is powered by real-life missions.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="sys-btn" onClick={() => setGoalOpen(true)}><Plus size={16} /> New Goal</button>
              <ShimmerButton onClick={() => { setCampaignForm(blankCampaign()); setCampaignOpen(true); }}><Plus size={16} /> New Campaign</ShimmerButton>
            </div>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      <TracingBeamTimeline>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {campaigns.map((campaign, campaignIndex) => (
            <ScrollReveal key={campaign.id} preset="fadeUp" delay={campaignIndex * 0.04}>
              <SpotlightCard beam={campaign.status === 'active'}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '5px' }}>
                      <Flag size={16} color="var(--holo-blue)" />
                      <span className="sys-badge">{campaign.difficulty}</span>
                      <span className="sys-badge sys-badge--purple">{campaign.story_enabled ? 'Original Story Arc' : 'Operations Only'}</span>
                      {campaign.category_name && <span className="sys-badge">{campaign.category_name}</span>}
                    </div>
                    <h2 className="system-title" style={{ margin: 0, fontSize: '1.2rem' }}>{campaign.title}</h2>
                    {campaign.story_enabled && campaign.description && <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>{campaign.description}</p>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ minWidth: '190px' }}>
                      <GlowProgressBar value={Number(campaign.progress_pct || 0)} max={100} label="Story Progress" sublabel={`${Math.round(Number(campaign.progress_pct || 0))}%`} color="var(--success)" />
                    </div>
                    <button type="button" className="sys-btn sys-btn--ghost" onClick={() => editCampaign(campaign)} aria-label={`Edit ${campaign.title}`} title="Edit campaign"><Edit3 size={15} /></button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {(campaign.chapters || []).map((chapter) => {
                    const done = chapter.status === 'completed';
                    const expired = chapter.operation_expired;
                    const missionCount = Number(chapter.mission_count || 0);
                    const missionsDone = Number(chapter.completed_mission_count || 0);
                    const canFinish = !done && !expired && chapter.status === 'in_progress' && (missionCount === 0 || missionsDone === missionCount);
                    const canStart = chapter.status === 'available' || expired || (chapter.status === 'in_progress' && !chapter.operation_started_at);
                    return (
                      <section key={chapter.id} style={{ padding: '14px', borderRadius: '12px', background: done ? 'rgba(72,213,151,0.08)' : 'rgba(255,255,255,0.76)', border: `1px solid ${done ? 'var(--success)' : expired ? 'rgba(225,6,0,.6)' : 'var(--border-subtle)'}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                          <div style={{ flex: 1, minWidth: 200 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '5px' }}>
                              <span className="system-eyebrow">Chapter {chapter.chapter_number}</span>
                              <span className={`sys-badge ${done ? 'sys-badge--success' : expired ? 'sys-badge--danger' : ''}`}>{expired ? 'Expired' : chapter.status.replace('_', ' ')}</span>
                              <span className="sys-badge"><Clock3 size={12} /> {durationName(chapter.operation_duration_hours)}</span>
                            </div>
                            <strong style={{ fontSize: '1rem' }}>{chapter.title}</strong>
                            {(chapter.description || chapter.completion_condition) && <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '4px 0' }}>{chapter.description || chapter.completion_condition}</p>}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: expired ? 'var(--danger)' : 'var(--text-secondary)', fontSize: '0.76rem', marginTop: '5px' }}>
                              <Clock3 size={13} /> {done ? `Operation completed${chapter.operation_attempts > 1 ? ` on attempt ${chapter.operation_attempts}` : ''}` : chapter.status === 'locked' ? 'Complete the previous chapter to unlock' : remainingTime(chapter, now)}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                            {!done && <button type="button" className="sys-btn sys-btn--ghost" onClick={() => setChapterEdit({ ...chapter })} aria-label="Edit chapter" title="Edit chapter"><Edit3 size={14} /></button>}
                            {canStart && <button type="button" className="sys-btn" onClick={() => startOperation(chapter)}>{expired ? 'Restart Operation' : 'Start Operation'}</button>}
                            {canFinish && <button type="button" className="sys-btn sys-btn--primary" onClick={() => completeOperation(chapter)}><CheckCircle2 size={14} /> Complete Chapter</button>}
                          </div>
                        </div>

                        <div style={{ marginTop: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
                            <div style={{ display: 'flex', gap: '7px', alignItems: 'center' }}><ScrollText size={15} color="var(--holo-blue)" /><strong style={{ fontSize: '0.86rem' }}>Real-Life Missions</strong><span className="sys-badge">{missionsDone}/{missionCount}</span></div>
                            {!done && <button type="button" className="sys-btn sys-btn--ghost" style={{ padding: '4px 8px', fontSize: '.74rem' }} onClick={() => { setNewMissionChapter(chapter); setMissionDraft(blankMission()); }}><Plus size={13} /> Add Mission</button>}
                          </div>
                          {missionCount === 0 ? <p style={{ color: 'var(--text-muted)', fontSize: '.8rem', margin: '7px 0' }}>No mission checklist on this older chapter.</p> : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                              {chapter.missions.map((mission) => (
                                <div key={mission.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '6px 8px', borderRadius: '8px', background: 'rgba(0,0,0,.025)' }}>
                                  <input type="checkbox" checked={mission.is_completed} disabled={done || chapter.status !== 'in_progress' || expired} onChange={(event) => updateMission(mission, { isCompleted: event.target.checked })} aria-label={`Mark ${mission.title} complete`} style={{ marginTop: '3px' }} />
                                  <button type="button" onClick={() => setMissionEdit({ ...mission })} disabled={done} style={{ flex: 1, textAlign: 'left', padding: 0, border: 0, background: 'none', color: 'inherit', cursor: done ? 'default' : 'pointer' }}>
                                    <span style={{ fontSize: '.84rem', textDecoration: mission.is_completed ? 'line-through' : 'none', opacity: mission.is_completed ? .66 : 1 }}>{mission.title}</span>
                                    {mission.description && <span style={{ display: 'block', color: 'var(--text-secondary)', fontSize: '.76rem', marginTop: '2px' }}>{mission.description}</span>}
                                  </button>
                                  {!done && <button type="button" className="sys-btn sys-btn--ghost" onClick={() => deleteMission(mission)} aria-label={`Remove ${mission.title}`} title="Remove mission" style={{ padding: '4px' }}><Trash2 size={13} /></button>}
                                </div>
                              ))}
                            </div>
                          )}
                          {missionCount > 0 && !done && <div style={{ marginTop: '7px' }}><GlowProgressBar value={missionsDone} max={missionCount} sublabel={`${missionsDone} of ${missionCount} missions complete`} /></div>}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </SpotlightCard>
            </ScrollReveal>
          ))}
          {campaigns.length === 0 && <HoloPanel><p style={{ margin: 0, color: 'var(--text-secondary)' }}>No campaigns yet. Create an original story arc or start a standalone operations campaign.</p></HoloPanel>}
        </div>
      </TracingBeamTimeline>

      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Target size={18} color="var(--gold)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.15rem' }}>Long-Term Goals &amp; Milestones</h2>
        </div>
        <div className="grid-2">
          {goals.map((goal) => (
              <div key={goal.id} style={{ padding: '14px', borderRadius: '10px', background: 'rgba(255,255,255,0.88)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>{goal.title}</strong><span className="sys-badge sys-badge--gold">{goal.horizon}</span></div>
              {goal.due_at && <div style={{ color: 'var(--text-secondary)', fontSize: '.78rem' }}>Goal deadline: {formatIstDeadline(goal.due_at)} IST</div>}
                <RealmSelect regions={regions} value={goal.region_id || ''} onChange={async (regionId) => { try { await api.patch(`/goals/${goal.id}`, { regionId: regionId || null }); await loadAll(); } catch (error) { pushToast({ tone: 'warn', title: 'Could Not Move Goal', message: error.message }); } }} label="Goal realm" />
              <GlowProgressBar value={Number(goal.current_value || 0)} max={Number(goal.target_value || 100)} sublabel={`${Math.round(Number(goal.current_value || 0))}/${goal.target_value} ${goal.unit}`} />
              {(goal.milestones || []).map((milestone) => (
                <div key={milestone.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: '6px', background: 'rgba(19,24,43,0.7)', fontSize: '0.82rem' }}>
                  <span>{milestone.title} (+{milestone.xp_reward} XP){milestone.due_at && <small style={{ display: 'block', opacity: .75, marginTop: 3 }}>Due {formatIstDeadline(milestone.due_at)} IST</small>}</span>
                  <button type="button" className={`sys-btn ${milestone.is_completed ? 'sys-btn--ghost' : 'sys-btn--primary'}`} disabled={milestone.is_completed} onClick={() => completeMilestone(milestone.id)} style={{ padding: '4px 10px', fontSize: '0.74rem' }}>{milestone.is_completed ? 'Achieved' : 'Claim Milestone'}</button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </HoloPanel>

      <Modal open={campaignOpen} onClose={() => setCampaignOpen(false)} title="Create Campaign" eyebrow="Story Arc / Timed Operations" maxWidth={760}>
        <form onSubmit={createCampaign} style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '75vh', overflowY: 'auto', paddingRight: '4px' }}>
          <input className="sys-input" placeholder="Campaign title" value={campaignForm.title} onChange={(e) => setCampaignForm({ ...campaignForm, title: e.target.value })} required />
          <label style={{ display: 'flex', alignItems: 'center', gap: '9px', color: 'var(--text-secondary)', fontSize: '.86rem' }}>
            <input type="checkbox" checked={campaignForm.storyEnabled} onChange={(e) => setCampaignForm({ ...campaignForm, storyEnabled: e.target.checked })} /> Include my original story (optional)
          </label>
          {campaignForm.storyEnabled && <textarea className="sys-textarea" rows={3} placeholder="Write your original story briefing. This can be edited later." value={campaignForm.description} onChange={(e) => setCampaignForm({ ...campaignForm, description: e.target.value })} />}
          <div className="grid-2">
            <select className="sys-select" value={campaignForm.goalId} onChange={(e) => setCampaignForm({ ...campaignForm, goalId: e.target.value })}><option value="">Parent Goal (Optional)</option>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select>
            <select className="sys-select" value={campaignForm.categoryId} onChange={(e) => setCampaignForm({ ...campaignForm, categoryId: e.target.value })}><option value="">Life Category (Optional)</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          </div>
          <RealmSelect regions={regions} value={campaignForm.regionId} onChange={(regionId) => setCampaignForm({ ...campaignForm, regionId })} label="Soul Realm for this campaign and its missions" />
          <select className="sys-select" value={campaignForm.difficulty} onChange={(e) => setCampaignForm({ ...campaignForm, difficulty: e.target.value })}><option value="normal">Normal</option><option value="hard">Hard</option><option value="epic">Epic</option><option value="legendary">Legendary</option><option value="mythical">Mythical</option></select>

          {campaignForm.chapters.map((chapter, chapterIndex) => (
            <section key={chapterIndex} style={{ border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><strong>Chapter {chapterIndex + 1} Operation</strong>{campaignForm.chapters.length > 1 && <button type="button" className="sys-btn sys-btn--ghost" onClick={() => setCampaignForm((prev) => ({ ...prev, chapters: prev.chapters.filter((_, i) => i !== chapterIndex) }))}>Remove</button>}</div>
              <input className="sys-input" placeholder="Chapter name" value={chapter.title} onChange={(e) => updateBuilderChapter(chapterIndex, { title: e.target.value })} required />
              {campaignForm.storyEnabled && <textarea className="sys-textarea" rows={2} placeholder="Optional story scene for this chapter" value={chapter.description} onChange={(e) => updateBuilderChapter(chapterIndex, { description: e.target.value })} />}
              <input className="sys-input" placeholder="Operation goal (optional)" value={chapter.completionCondition} onChange={(e) => updateBuilderChapter(chapterIndex, { completionCondition: e.target.value })} />
              <div className="grid-2">
                <select className="sys-select" value={chapter.durationChoice} onChange={(e) => updateBuilderChapter(chapterIndex, { durationChoice: e.target.value })}><option value="24">24-hour operation</option><option value="168">7-day operation</option><option value="custom">Custom duration</option></select>
                {chapter.durationChoice === 'custom' && <label style={{ color: 'var(--text-secondary)', fontSize: '.78rem' }}>Hours (1–8760)<input className="sys-input" type="number" min="1" max="8760" value={chapter.customHours} onChange={(e) => updateBuilderChapter(chapterIndex, { customHours: e.target.value })} required /></label>}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}><strong style={{ fontSize: '.86rem' }}>Real-Life Missions</strong><button type="button" className="sys-btn sys-btn--ghost" onClick={() => updateBuilderChapter(chapterIndex, { missions: [...chapter.missions, blankMission()] })}><Plus size={13} /> Add Mission</button></div>
              {chapter.missions.map((mission, missionIndex) => (
                <div key={missionIndex} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: '6px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}><input className="sys-input" placeholder="Real-life task (e.g. finish a study session)" value={mission.title} onChange={(e) => updateBuilderMission(chapterIndex, missionIndex, { title: e.target.value })} required /><input className="sys-input" placeholder="Details / what counts as done" value={mission.description} onChange={(e) => updateBuilderMission(chapterIndex, missionIndex, { description: e.target.value })} /><RealmSelect regions={regions} value={mission.regionId || campaignForm.regionId} onChange={(regionId) => updateBuilderMission(chapterIndex, missionIndex, { regionId })} label="Realm for this mission" /></div>
                  {chapter.missions.length > 1 && <button type="button" className="sys-btn sys-btn--ghost" onClick={() => updateBuilderChapter(chapterIndex, { missions: chapter.missions.filter((_, i) => i !== missionIndex) })} aria-label="Remove mission"><Trash2 size={14} /></button>}
                </div>
              ))}
            </section>
          ))}
          <button type="button" className="sys-btn" onClick={addBuilderChapter}><Plus size={15} /> Add Chapter</button>
          <button type="submit" className="sys-btn sys-btn--primary">Create Campaign</button>
        </form>
      </Modal>

      <Modal open={Boolean(campaignEdit)} onClose={() => setCampaignEdit(null)} title="Edit Campaign" eyebrow="Campaign Settings">
        {campaignEdit && <form onSubmit={saveCampaign} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Campaign title" value={campaignEdit.form.title} onChange={(e) => setCampaignEdit({ ...campaignEdit, form: { ...campaignEdit.form, title: e.target.value } })} required />
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}><input type="checkbox" checked={campaignEdit.form.storyEnabled} onChange={(e) => setCampaignEdit({ ...campaignEdit, form: { ...campaignEdit.form, storyEnabled: e.target.checked } })} /> Include original story</label>
          {campaignEdit.form.storyEnabled && <textarea className="sys-textarea" rows={4} placeholder="Campaign story" value={campaignEdit.form.description} onChange={(e) => setCampaignEdit({ ...campaignEdit, form: { ...campaignEdit.form, description: e.target.value } })} />}
          <RealmSelect regions={regions} value={campaignEdit.form.regionId} onChange={(regionId) => setCampaignEdit({ ...campaignEdit, form: { ...campaignEdit.form, regionId } })} />
          <select className="sys-select" value={campaignEdit.form.difficulty} onChange={(e) => setCampaignEdit({ ...campaignEdit, form: { ...campaignEdit.form, difficulty: e.target.value } })}><option value="normal">Normal</option><option value="hard">Hard</option><option value="epic">Epic</option><option value="legendary">Legendary</option><option value="mythical">Mythical</option></select>
          <button type="submit" className="sys-btn sys-btn--primary">Save Campaign</button>
        </form>}
      </Modal>

      <Modal open={Boolean(chapterEdit)} onClose={() => setChapterEdit(null)} title="Edit Chapter Operation" eyebrow="Chapter Settings">
        {chapterEdit && <form onSubmit={saveChapter} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Chapter title" value={chapterEdit.title} onChange={(e) => setChapterEdit({ ...chapterEdit, title: e.target.value })} required />
          <textarea className="sys-textarea" rows={3} placeholder="Story scene (optional)" value={chapterEdit.description || ''} onChange={(e) => setChapterEdit({ ...chapterEdit, description: e.target.value })} />
          <input className="sys-input" placeholder="Operation goal" value={chapterEdit.completion_condition || ''} onChange={(e) => setChapterEdit({ ...chapterEdit, completion_condition: e.target.value })} />
          <label style={{ color: 'var(--text-secondary)', fontSize: '.82rem' }}>Operation duration in hours (24, 168, or custom)<input className="sys-input" type="number" min="1" max="8760" value={chapterEdit.operation_duration_hours} onChange={(e) => setChapterEdit({ ...chapterEdit, operation_duration_hours: e.target.value })} required /></label>
          <button type="submit" className="sys-btn sys-btn--primary">Save Chapter</button>
        </form>}
      </Modal>

      <Modal open={Boolean(missionEdit)} onClose={() => setMissionEdit(null)} title="Edit Real-Life Mission" eyebrow="Mission Editor">
        {missionEdit && <form onSubmit={saveMission} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Mission title" value={missionEdit.title} onChange={(e) => setMissionEdit({ ...missionEdit, title: e.target.value })} required />
          <textarea className="sys-textarea" rows={3} placeholder="What counts as complete?" value={missionEdit.description || ''} onChange={(e) => setMissionEdit({ ...missionEdit, description: e.target.value })} />
          <RealmSelect regions={regions} value={missionEdit.region_id || ''} onChange={(regionId) => setMissionEdit({ ...missionEdit, region_id: regionId })} label="Realm for this mission" />
          <button type="submit" className="sys-btn sys-btn--primary">Save Mission</button>
        </form>}
      </Modal>

      <Modal open={Boolean(newMissionChapter)} onClose={() => setNewMissionChapter(null)} title="Add Real-Life Mission" eyebrow={newMissionChapter?.title || 'Mission Editor'}>
        <form onSubmit={addMission} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Task to complete in real life" value={missionDraft.title} onChange={(e) => setMissionDraft({ ...missionDraft, title: e.target.value })} required />
          <textarea className="sys-textarea" rows={3} placeholder="What counts as complete?" value={missionDraft.description} onChange={(e) => setMissionDraft({ ...missionDraft, description: e.target.value })} />
          <RealmSelect regions={regions} value={missionDraft.regionId || campaigns.find((campaign) => campaign.id === newMissionChapter?.campaign_id)?.region_id || ''} onChange={(regionId) => setMissionDraft({ ...missionDraft, regionId })} label="Realm for this mission" />
          <button type="submit" className="sys-btn sys-btn--primary">Add Mission</button>
        </form>
      </Modal>

      <Modal open={goalOpen} onClose={() => setGoalOpen(false)} title="Create Long-Term Goal" eyebrow="Ambition Architect">
        <form onSubmit={createGoal} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Goal Title" value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} required />
          <textarea className="sys-textarea" placeholder="Why this matters..." value={goalForm.description} onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })} />
          <div className="grid-2"><select className="sys-select" value={goalForm.horizon} onChange={(e) => setGoalForm({ ...goalForm, horizon: e.target.value })}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option><option value="multi_year">Multi-Year</option></select><select className="sys-select" value={goalForm.categoryId} onChange={(e) => setGoalForm({ ...goalForm, categoryId: e.target.value })}><option value="">Category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
          <RealmSelect regions={regions} value={goalForm.regionId} onChange={(regionId) => setGoalForm({ ...goalForm, regionId })} label="Soul Realm for this goal and its milestone rewards" />
          <div className="grid-2">
            <label style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>Goal deadline (IST)<input className="sys-input" type="datetime-local" min={toIstDateTimeInput()} value={goalForm.dueAt} onChange={(e) => setGoalForm({ ...goalForm, dueAt: e.target.value })} /></label>
            <label style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>Goal reminder<select className="sys-select" value={goalForm.reminderMinutes} onChange={(e) => setGoalForm({ ...goalForm, reminderMinutes: e.target.value })}><option value="0">At the deadline</option><option value="5">5 minutes before</option><option value="10">10 minutes before</option><option value="15">15 minutes before</option><option value="30">30 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option></select></label>
          </div>
          {[1, 2].map((number) => (
            <div key={number} className="holo-panel" style={{ padding: 10, display: 'grid', gap: 8 }}>
              <input className="sys-input" placeholder={`Milestone ${number} (optional)`} value={goalForm[`milestone${number}`]} onChange={(e) => setGoalForm({ ...goalForm, [`milestone${number}`]: e.target.value })} />
              <label style={{ fontSize: '.76rem', color: 'var(--text-secondary)' }}>Milestone deadline (IST)<input className="sys-input" type="datetime-local" min={toIstDateTimeInput()} value={goalForm[`milestone${number}DueAt`]} onChange={(e) => setGoalForm({ ...goalForm, [`milestone${number}DueAt`]: e.target.value })} /></label>
            </div>
          ))}
          <button type="submit" className="sys-btn sys-btn--primary">Create Goal</button>
        </form>
      </Modal>
    </div>
  );
}
