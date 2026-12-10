import React, { useEffect, useState } from 'react';
import { Globe, Lock, Plus } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { WorldMapVisual } from '../components/visuals/WorldMapVisual.jsx';
import {
  DecryptedText,
  ScrollReveal,
  ShimmerButton,
  SpotlightCard,
} from '../components/fx/index.js';

export function WorldMapPage() {
  const [regions, setRegions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', description: '', colorHex: '#36B8FF' });

  const loadRegions = async () => {
    const data = await api.get('/world');
    setRegions(data || []);
    if (data?.length && !selected) {
      selectRegion(data[0]);
    }
  };

  const selectRegion = async (region) => {
    setSelected(region);
    if (region.is_unlocked) {
      const d = await api.get(`/world/${region.id}`).catch(() => null);
      setDetail(d);
    } else {
      setDetail(null);
    }
  };

  useEffect(() => {
    soundEngine.setSceneAmbience('world');
    loadRegions();
  }, []);

  const createCategoryRegion = async (e) => {
    e.preventDefault();
    await api.post('/categories', { ...catForm, createWorldRegion: true });
    setModalOpen(false);
    setCatForm({ name: '', description: '', colorHex: '#36B8FF' });
    await loadRegions();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="glow" beam>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div className="system-eyebrow">
                <DecryptedText text="Progression Universe" />
              </div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.45rem' }}>
                Interactive World Map &amp; Life Realms
              </h1>
            </div>
            <ShimmerButton onClick={() => setModalOpen(true)}>
              <Plus size={16} /> Custom Category / Realm
            </ShimmerButton>
          </div>
        </SpotlightCard>
      </ScrollReveal>

      <HoloPanel style={{ padding: '12px' }}>
        <WorldMapVisual
          regions={regions}
          selectedId={selected?.id}
          onSelect={selectRegion}
          height={400}
        />
      </HoloPanel>

      <div className="grid-2">
        <HoloPanel>
          <h2 className="system-title" style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>
            Realms &amp; Unlock Status
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
            {regions.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => selectRegion(r)}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  background: selected?.id === r.id ? 'rgba(54,184,255,0.16)' : 'rgba(7,8,18,0.65)',
                  border: `1px solid ${selected?.id === r.id ? 'var(--holo-blue)' : 'var(--border-subtle)'}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {r.is_unlocked ? <Globe size={14} color={r.color_hex || 'var(--holo-blue)'} /> : <Lock size={14} />}
                    {r.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {r.active_quests || 0} active quests • {r.active_campaigns || 0} campaigns
                  </div>
                </div>
                <span className={`sys-badge ${r.is_unlocked ? 'sys-badge--success' : ''}`}>
                  {r.is_unlocked ? 'Unlocked' : `Rank Tier ${r.required_rank_order}`}
                </span>
              </button>
            ))}
          </div>
        </HoloPanel>

        <HoloPanel>
          <div className="system-eyebrow">Selected Realm</div>
          <h2 className="system-title" style={{ margin: '4px 0 8px', fontSize: '1.2rem' }}>
            {selected?.name || 'Select a Floating Island'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            {selected?.description}
          </p>

          {!selected?.is_unlocked ? (
            <div className="sys-badge sys-badge--warning">
              Locked — Ascend to Rank Tier {selected?.required_rank_order} to unlock this dimension.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
              <div className="system-eyebrow">Linked Quests ({detail?.quests?.length || 0})</div>
              {(detail?.quests || []).slice(0, 6).map((q) => (
                <div
                  key={q.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: 'rgba(7,8,18,0.65)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.84rem',
                  }}
                >
                  <span>{q.name}</span>
                  <span className="sys-badge">{q.status}</span>
                </div>
              ))}
              {(!detail?.quests || detail.quests.length === 0) && (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  No quests assigned to this realm yet.
                </div>
              )}
            </div>
          )}
        </HoloPanel>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Custom Life Category & Realm" eyebrow="Universe Expansion">
        <form onSubmit={createCategoryRegion} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="sys-input" placeholder="Category / Realm Name" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required />
          <textarea className="sys-textarea" placeholder="Description..." value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
          <label style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Realm Accent Color
            <input type="color" value={catForm.colorHex} onChange={(e) => setCatForm({ ...catForm, colorHex: e.target.value })} style={{ marginLeft: '10px' }} />
          </label>
          <button type="submit" className="sys-btn sys-btn--primary">Manifest Realm</button>
        </form>
      </Modal>
    </div>
  );
}
