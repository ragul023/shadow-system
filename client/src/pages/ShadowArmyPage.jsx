import React, { useEffect, useState } from 'react';
import { Ghost, Lock, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine.js';
import { RARITY_COLORS } from '../config/constants.js';
import { api } from '../services/apiClient.js';
import { ShadowArmyVisual } from '../components/visuals/ShadowArmyVisual.jsx';
import {
  DecryptedText,
  MeteorsOverlay,
  ScrollReveal,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../components/fx/index.js';

export function ShadowArmyPage() {
  const [soldiers, setSoldiers] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    soundEngine.setSceneAmbience('shadow_army');
    api.get('/army').then((data) => {
      setSoldiers(data || []);
      if (data?.length) setSelected(data[0]);
    });
  }, []);

  const unlockedCount = soldiers.filter((s) => s.unlocked).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <SpotlightCard variant="shadow" beam style={{ padding: '12px' }}>
          <MeteorsOverlay count={10} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', padding: '0 4px' }}>
            <div>
              <div className="system-eyebrow" style={{ color: 'var(--holo-blue)' }}>
                <DecryptedText text={`GOTEI 13 DIVISIONS (${unlockedCount}/${soldiers.length})`} />
              </div>
              <h1 className="system-title" style={{ margin: 0, fontSize: '1.4rem' }}>
                Gotei 13 Roster
              </h1>
            </div>
            <span className="sys-badge">Recruited Through Hollow Trials</span>
          </div>

          <ShadowArmyVisual
            soldiers={soldiers}
            selectedId={selected?.id}
            onSelect={setSelected}
            height={360}
          />
        </SpotlightCard>
      </ScrollReveal>

      <StaggerGrid className="grid-3">
        {soldiers.map((s) => {
          const color = RARITY_COLORS[s.rarity] || '#702DAB';
          return (
            <StaggerItem key={s.id}>
              <SpotlightCard
                variant={s.unlocked ? 'shadow' : 'default'}
                beam={s.unlocked}
                tilt
                onClick={() => setSelected(s)}
                style={{
                  cursor: 'pointer',
                  height: '100%',
                  opacity: s.unlocked ? 1 : 0.7,
                  borderColor: selected?.id === s.id ? 'var(--holo-blue)' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span className="sys-badge" style={{ borderColor: color, color }}>
                    {s.rarity}
                  </span>
                  {s.unlocked ? (
                    <span className="sys-badge sys-badge--purple">
                      <Sparkles size={12} /> +{s.power_rating} PWR
                    </span>
                  ) : (
                    <span className="sys-badge">
                      <Lock size={12} /> Sealed
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Ghost size={18} color={s.unlocked ? color : 'var(--text-muted)'} />
                  <div>
                    <div className="system-title" style={{ fontSize: '1.08rem' }}>{s.name}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{s.title}</div>
                  </div>
                </div>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '10px 0 6px' }}>
                  {s.description}
                </p>
                <div style={{ fontSize: '0.76rem', color: 'var(--holo-blue)', marginBottom: '4px' }}>
                  <strong>Ability:</strong> {s.special_ability}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--gold)' }}>
                  <strong>Unlock:</strong> {s.unlock_condition}
                </div>
              </SpotlightCard>
            </StaggerItem>
          );
        })}
      </StaggerGrid>
    </div>
  );
}
