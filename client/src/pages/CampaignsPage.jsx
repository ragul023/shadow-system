import React, { useEffect, useState } from 'react';
import { CheckCircle2, Flag, Plus, Target } from 'lucide-react';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { GlowProgressBar } from '../components/common/GlowProgressBar.jsx';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import {
  DecryptedText,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
  TracingBeamTimeline,
} from '../components/fx/index.js';

export function CampaignsPage() {
  const { refreshHunter, handleRewardFeedback, pushToast } = useHunter();
  const [goals, setGoals] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [categories, setCategories] = useState([]);

  const [goalOpen, setGoalOpen] = useState(false);
  const [campOpen, setCampOpen] = useState(false);

  const [goalForm, setGoalForm] = useState({
    title: '',
    description: '',
    horizon: 'quarterly',
    categoryId: '',
    milestone1: '',
    milestone2: '',
  });
  const [campForm, setCampForm] = useState({
    title: '',
    description: '',
    goalId: '',
    categoryId: '',
    difficulty: 'hard',
    chapter1: '',
    chapter2: '',
    chapter3: '',
  });

  const loadAll = async () => {
    const [g, c, cat] = await Promise.all([
      api.get('/goals'),
      api.get('/campaigns'),
      api.get('/categories'),
    ]);
    setGoals(g || []);
    setCampaigns(c || []);
    setCategories(cat || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const createGoal = async (e) => {
    e.preventDefault();
    const milestones = [goalForm.milestone1, goalForm.milestone2]
      .filter(Boolean)
      .map((t) => ({ title: t, xpReward: 300 }));
    await api.post('/goals', {
      title: goalForm.title,
      description: goalForm.description,
      horizon: goalForm.horizon,
      categoryId: goalForm.categoryId || null,
      milestones,
    });
    setGoalOpen(false);
    setGoalForm({ title: '', description: '', horizon: 'quarterly', categoryId: '', milestone1: '', milestone2: '' });
    await loadAll();
  };

  const createCampaign = async (e) => {
    e.preventDefault();
    const chapters = [campForm.chapter1, campForm.chapter2, campForm.chapter3]
      .filter(Boolean)
      .map((t) => ({ title: t }));
    await api.post('/campaigns', {
      title: campForm.title,
      description: campForm.description,
      goalId: campForm.goalId || null,
      categoryId: campForm.categoryId || null,
      difficulty: campForm.difficulty,
      chapters,
    });
    setCampOpen(false);
    setCampForm({ title: '', description: '', goalId: '', categoryId: '', difficulty: 'hard', chapter1: '', chapter2: '', chapter3: '' });
    await loadAll();
  };

  const completeMilestone = async (mId) => {
    try {
      const res = await api.post(`/goals/milestones/${mId}/complete`, {});
      handleRewardFeedback(res.reward);
      await Promise.all([refreshHunter(), loadAll()]);
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Notice', message: err.message });
    }
  };

  const advanceChapter = async (chapter) => {
    const nextStatus = chapter.status === 'completed' ? 'in_progress' : 'completed';
    try {
      await api.patch(`/campaigns/chapters/${chapter.id}`, { status: nextStatus });
      await loadAll();
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Notice', message: err.message });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div className="system-eyebrow">
                <DecryptedText text="Strategic Progression Engine" />
              </div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem' }}>
                Goals, Milestones &amp; RPG Campaigns
              </h1>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="sys-btn" onClick={() => setGoalOpen(true)}>
                <Plus size={16} /> New Goal
              </button>
              <ShimmerButton onClick={() => setCampOpen(true)}>
                <Plus size={16} /> New Campaign
              </ShimmerButton>
            </div>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      {/* Campaigns & Chapter Map with TracingBeam */}
      <TracingBeamTimeline>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {campaigns.map((c, idx) => (
            <ScrollReveal key={c.id} preset="fadeUp" delay={idx * 0.05}>
              <SpotlightCard beam={c.status === 'active'}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                      <Flag size={16} color="var(--holo-blue)" />
                      <span className="sys-badge">{c.difficulty}</span>
                      {c.category_name && <span className="sys-badge sys-badge--purple">{c.category_name}</span>}
                    </div>
                    <h2 className="system-title" style={{ margin: 0, fontSize: '1.2rem' }}>{c.title}</h2>
                    <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>{c.description}</p>
                  </div>
                  <div style={{ minWidth: '210px' }}>
                    <GlowProgressBar
                      value={Number(c.progress_pct || 0)}
                      max={100}
                      label="Campaign Progress"
                      sublabel={`${Math.round(Number(c.progress_pct || 0))}%`}
                      color="var(--success)"
                    />
                  </div>
                </div>

                <div className="grid-3">
                  {(c.chapters || []).map((ch) => {
                    const done = ch.status === 'completed';
                    return (
                      <div
                        key={ch.id}
                        style={{
                          padding: '12px',
                          borderRadius: '10px',
                          background: done ? 'rgba(72,213,151,0.1)' : 'rgba(255,255,255,0.88)',
                          border: `1px solid ${done ? 'var(--success)' : 'var(--border-subtle)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <span className="system-eyebrow">Chapter {ch.chapter_number}</span>
                          <span className={`sys-badge ${done ? 'sys-badge--success' : ''}`}>{ch.status}</span>
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '8px' }}>{ch.title}</div>
                        <button
                          type="button"
                          className={`sys-btn ${done ? 'sys-btn--ghost' : 'sys-btn--primary'}`}
                          style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                          onClick={() => advanceChapter(ch)}
                        >
                          <CheckCircle2 size={13} /> {done ? 'Reopen' : 'Complete Chapter'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </SpotlightCard>
            </ScrollReveal>
          ))}
        </div>
      </TracingBeamTimeline>

      {/* Long-Term Goals & Milestones */}
      <HoloPanel>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Target size={18} color="var(--gold)" />
          <h2 className="system-title" style={{ margin: 0, fontSize: '1.15rem' }}>
            Long-Term Goals &amp; Milestones
          </h2>
        </div>
        <div className="grid-2">
          {goals.map((g) => (
            <div
              key={g.id}
              style={{
                padding: '14px',
                borderRadius: '10px',
                background: 'rgba(255,255,255,0.88)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>{g.title}</strong>
                <span className="sys-badge sys-badge--gold">{g.horizon}</span>
              </div>
              <GlowProgressBar
                value={Number(g.current_value || 0)}
                max={Number(g.target_value || 100)}
                sublabel={`${Math.round(Number(g.current_value || 0))}/${g.target_value} ${g.unit}`}
              />
              {(g.milestones || []).map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '7px 10px',
                    borderRadius: '6px',
                    background: 'rgba(19,24,43,0.7)',
                    fontSize: '0.82rem',
                  }}
                >
                  <span>{m.title} (+{m.xp_reward} XP)</span>
                  <button
                    type="button"
                    className={`sys-btn ${m.is_completed ? 'sys-btn--ghost' : 'sys-btn--primary'}`}
                    disabled={m.is_completed}
                    onClick={() => completeMilestone(m.id)}
                    style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                  >
                    {m.is_completed ? 'Achieved' : 'Claim Milestone'}
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </HoloPanel>

      <Modal open={goalOpen} onClose={() => setGoalOpen(false)} title="Create Long-Term Goal" eyebrow="Ambition Architect">
        <form onSubmit={createGoal} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Goal Title" value={goalForm.title} onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })} required />
          <textarea className="sys-textarea" placeholder="Why this matters..." value={goalForm.description} onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })} />
          <div className="grid-2">
            <select className="sys-select" value={goalForm.horizon} onChange={(e) => setGoalForm({ ...goalForm, horizon: e.target.value })}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
              <option value="multi_year">Multi-Year</option>
            </select>
            <select className="sys-select" value={goalForm.categoryId} onChange={(e) => setGoalForm({ ...goalForm, categoryId: e.target.value })}>
              <option value="">Category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <input className="sys-input" placeholder="Milestone 1 (optional)" value={goalForm.milestone1} onChange={(e) => setGoalForm({ ...goalForm, milestone1: e.target.value })} />
          <input className="sys-input" placeholder="Milestone 2 (optional)" value={goalForm.milestone2} onChange={(e) => setGoalForm({ ...goalForm, milestone2: e.target.value })} />
          <button type="submit" className="sys-btn sys-btn--primary">Create Goal</button>
        </form>
      </Modal>

      <Modal open={campOpen} onClose={() => setCampOpen(false)} title="Create RPG Campaign" eyebrow="Campaign Builder">
        <form onSubmit={createCampaign} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input className="sys-input" placeholder="Campaign Title" value={campForm.title} onChange={(e) => setCampForm({ ...campForm, title: e.target.value })} required />
          <textarea className="sys-textarea" placeholder="Campaign Briefing..." value={campForm.description} onChange={(e) => setCampForm({ ...campForm, description: e.target.value })} />
          <div className="grid-2">
            <select className="sys-select" value={campForm.goalId} onChange={(e) => setCampForm({ ...campForm, goalId: e.target.value })}>
              <option value="">Parent Goal (Optional)</option>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
            <select className="sys-select" value={campForm.categoryId} onChange={(e) => setCampForm({ ...campForm, categoryId: e.target.value })}>
              <option value="">Life Category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <input className="sys-input" placeholder="Chapter 1 Title" value={campForm.chapter1} onChange={(e) => setCampForm({ ...campForm, chapter1: e.target.value })} required />
          <input className="sys-input" placeholder="Chapter 2 Title" value={campForm.chapter2} onChange={(e) => setCampForm({ ...campForm, chapter2: e.target.value })} />
          <input className="sys-input" placeholder="Chapter 3 / Final Boss Title" value={campForm.chapter3} onChange={(e) => setCampForm({ ...campForm, chapter3: e.target.value })} />
          <button type="submit" className="sys-btn sys-btn--primary">Launch Campaign</button>
        </form>
      </Modal>
    </div>
  );
}
