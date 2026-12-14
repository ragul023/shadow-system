import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Flame, Globe, Plus, ScrollText, Shield, Target, Zap } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { WorldMapVisual } from '../components/visuals/WorldMapVisual.jsx';
import { DecryptedText, ScrollReveal, ShimmerButton, SpotlightCard } from '../components/fx/index.js';

const number = (value) => Number(value || 0).toLocaleString();
const detailStyle = { border: '1px solid rgba(225,6,0,.22)', borderRadius: 9, padding: '9px 11px', background: 'rgba(8,12,18,.88)', color: '#F5F2ED' };
const summaryStyle = { cursor: 'pointer', color: 'var(--pm-yellow)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 };
const realmPanelStyle = {
  background: 'linear-gradient(145deg, rgba(18,21,26,.98), rgba(6,8,11,.97))',
  color: '#F5F2ED',
  '--text-primary': '#F5F2ED',
  '--text-secondary': 'rgba(245,242,237,.78)',
  '--text-muted': 'rgba(245,242,237,.58)',
  '--gold': '#F4C45E',
};

export function WorldMapPage() {
  const [regions, setRegions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', description: '', colorHex: '#E10600' });

  const loadRegions = async () => {
    const data = await api.get('/world');
    setRegions(data || []);
    if (data?.length && !selected) selectRegion(data[0]);
  };

  const selectRegion = async (region) => {
    setSelected(region);
    const data = await api.get(`/world/${region.id}`).catch(() => null);
    setDetail(data);
  };

  useEffect(() => {
    soundEngine.setSceneAmbience('world');
    loadRegions();
  }, []);

  const createCategoryRegion = async (event) => {
    event.preventDefault();
    await api.post('/categories', { ...catForm, createWorldRegion: true });
    setModalOpen(false);
    setCatForm({ name: '', description: '', colorHex: '#E10600' });
    await loadRegions();
  };

  const stats = detail?.stats || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="shadow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div className="system-eyebrow" style={{ color: 'var(--pm-yellow)' }}><DecryptedText text="SEIREITEI · SPIRITUAL REALM NETWORK" /></div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.5rem' }}>Soul Realms</h1>
              <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '.86rem', maxWidth: 720 }}>
                Assign quests, daily habits, goals, campaigns, and Hollow Incursion operations to a realm. Track activity and earned rewards across your network.
              </p>
            </div>
            <ShimmerButton onClick={() => setModalOpen(true)}><Plus size={16} /> Create Category &amp; Realm</ShimmerButton>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      <HoloPanel variant="shadow" style={{ padding: 9, background: 'linear-gradient(145deg, #171a20, #080a0d)' }}>
        <WorldMapVisual regions={regions} selectedId={selected?.id} onSelect={selectRegion} height={420} />
      </HoloPanel>

      <div className="grid-2">
        <HoloPanel variant="glow" style={realmPanelStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
            <h2 className="system-title" style={{ margin: 0, fontSize: '1.08rem' }}>Seireitei Districts</h2>
            <span className="sys-badge">{regions.length} REALMS</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 390, overflowY: 'auto' }}>
            {regions.map((region) => (
              <button key={region.id} type="button" onClick={() => selectRegion(region)} style={{ textAlign: 'left', padding: '10px 11px', borderRadius: 8, cursor: 'pointer', color: '#F5F2ED', background: selected?.id === region.id ? 'linear-gradient(100deg,rgba(225,6,0,.28),rgba(8,12,18,.94))' : 'rgba(8,12,18,.88)', border: `1px solid ${selected?.id === region.id ? 'rgba(225,6,0,.72)' : 'rgba(100,110,122,.7)'}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Globe size={14} color={region.color_hex || 'var(--pm-yellow)'} />{region.name}
                  </div>
                  <div style={{ fontSize: '.72rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                    {region.active_quests || 0} active / {region.total_quests || 0} quests · {region.active_habits || 0} habits · {region.active_campaigns || 0} campaigns
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '.7rem', color: 'var(--gold)', marginTop: 3 }}>
                    <span>⚡ {number(region.xp_earned)} XP</span><span>◉ {number(region.coins_earned)} coins</span>
                  </div>
                </div>
                <span className="sys-badge sys-badge--success" style={{ flexShrink: 0 }}>Open</span>
              </button>
            ))}
          </div>
        </HoloPanel>

        <HoloPanel variant="shadow" style={realmPanelStyle}>
          <div className="system-eyebrow" style={{ color: 'var(--pm-yellow)' }}>Selected District · Realm Intelligence</div>
          <h2 className="system-title" style={{ margin: '4px 0 7px', fontSize: '1.2rem' }}>{selected?.name || 'Select a realm from the map'}</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '.84rem', margin: '0 0 10px' }}>{selected?.description}</p>

          <>
            {detail && <>
              <div className="grid-2" style={{ marginBottom: 10 }}>
                <div className="sys-badge sys-badge--gold"><Zap size={14} /> {number(stats.xp_earned)} XP earned</div>
                <div className="sys-badge sys-badge--gold"><Coins size={14} /> {number(stats.coins_earned)} coins earned</div>
                <div className="sys-badge"><CheckCircle2 size={14} /> {stats.completed_quest_count || 0}/{stats.quest_count || 0} quests complete</div>
                <div className="sys-badge"><Flame size={14} /> {stats.habit_count || 0} active habits · {stats.campaign_count || 0} campaigns</div>
              </div>

              <details open style={detailStyle}>
                <summary style={summaryStyle}><ScrollText size={16} /> Realm Activity &amp; Reward Ledger</summary>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 11 }}>
                  <details open style={detailStyle}>
                    <summary style={summaryStyle}><Target size={15} /> Quests ({detail?.quests?.length || 0})</summary>
                    <div style={{ display: 'grid', gap: 5, marginTop: 8 }}>
                      {(detail?.quests || []).map((quest) => <div key={quest.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 8px', borderRadius: 6, background: 'rgba(255,255,255,.07)', fontSize: '.76rem' }}><span>{quest.name}<small style={{ display: 'block', color: 'rgba(245,242,237,.68)' }}>{quest.status}</small></span><span style={{ color: '#F4C45E', textAlign: 'right', whiteSpace: 'nowrap' }}>+{quest.xp_earned} XP<br />+{quest.coins_earned} coins</span></div>)}
                      {!detail?.quests?.length && <div style={{ color: 'rgba(245,242,237,.72)', fontSize: '.76rem' }}>No quests assigned to this realm yet.</div>}
                    </div>
                  </details>
                  <details style={detailStyle}>
                    <summary style={summaryStyle}><Flame size={15} /> Habits &amp; Goals ({(detail?.habits?.length || 0) + (detail?.goals?.length || 0)})</summary>
                    <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                      {(detail?.habits || []).map((habit) => <div key={habit.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '.76rem' }}><span>{habit.name} · {habit.checkins} check-ins</span><span style={{ color: 'var(--gold)', whiteSpace: 'nowrap' }}>+{habit.xp_earned} XP · +{habit.coins_earned} coins</span></div>)}
                      {(detail?.goals || []).map((goal) => <div key={goal.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '.76rem' }}><span>{goal.title} · {goal.current_value}/{goal.target_value} {goal.unit}</span><span style={{ color: 'var(--gold)', whiteSpace: 'nowrap' }}>+{goal.xp_earned} XP · +{goal.coins_earned} coins</span></div>)}
                      {!detail?.habits?.length && !detail?.goals?.length && <div style={{ color: 'rgba(245,242,237,.72)', fontSize: '.76rem' }}>No habits or goals assigned.</div>}
                    </div>
                  </details>
                  <details style={detailStyle}>
                    <summary style={summaryStyle}><Shield size={15} /> Campaigns &amp; Hollow Incursions ({(detail?.campaigns?.length || 0) + (detail?.campaignTasks?.length || 0) + (detail?.incursions?.length || 0)})</summary>
                    <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                      {(detail?.campaigns || []).map((campaign) => <div key={campaign.id} style={{ fontSize: '.76rem' }}>{campaign.title} · {campaign.progress_pct}%</div>)}
                      {(detail?.incursions || []).map((operation) => <div key={operation.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '.76rem' }}><span>Path {operation.story_path_number} / Gate {operation.instance_order}: {operation.name} · {operation.run_status || 'not entered'}</span><span style={{ color: 'var(--gold)', whiteSpace: 'nowrap' }}>+{operation.xp_earned} XP · +{operation.coins_earned} coins</span></div>)}
                      {!detail?.campaigns?.length && !detail?.campaignTasks?.length && !detail?.incursions?.length && <div style={{ color: 'rgba(245,242,237,.72)', fontSize: '.76rem' }}>No campaigns or operations assigned.</div>}
                      {(detail?.campaignTasks || []).map((task) => <div key={task.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '.76rem' }}><span>{task.title} · {task.is_completed ? 'complete' : 'open'}</span><span style={{ color: task.is_completed ? '#64D98B' : 'rgba(245,242,237,.72)' }}>{task.is_completed ? 'DONE' : 'IN PROGRESS'}</span></div>)}
                    </div>
                  </details>
                </div>
              </details>
              <div style={{ color: 'rgba(245,242,237,.72)', fontSize: '.7rem', marginTop: 8 }}>
                Focus sessions: {Math.floor(Number(stats.focus_seconds || 0) / 3600)}h {Math.floor((Number(stats.focus_seconds || 0) % 3600) / 60)}m · Rewards show credited amounts.
              </div>
            </>}
          </>
        </HoloPanel>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Custom Category & Realm" eyebrow="Soul Society Expansion">
        <form onSubmit={createCategoryRegion} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input className="sys-input" placeholder="Category / Realm Name" value={catForm.name} onChange={(event) => setCatForm({ ...catForm, name: event.target.value })} required />
          <textarea className="sys-textarea" placeholder="Description..." value={catForm.description} onChange={(event) => setCatForm({ ...catForm, description: event.target.value })} />
          <label style={{ fontSize: '.82rem', color: 'var(--text-secondary)' }}>Realm Accent Color<input type="color" value={catForm.colorHex} onChange={(event) => setCatForm({ ...catForm, colorHex: event.target.value })} style={{ marginLeft: 10 }} /></label>
          <button type="submit" className="sys-btn sys-btn--primary">Create Realm</button>
        </form>
      </Modal>
    </div>
  );
}
