import React, { useEffect, useState } from 'react';
import { ArrowUpCircle, Shield, ShoppingBag, Check } from 'lucide-react';
import { RARITY_COLORS, SLOT_LABELS } from '../config/constants.js';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { InventoryVisual } from '../components/visuals/InventoryVisual.jsx';
import {
  AnimatedNumber,
  DecryptedText,
  ScrollReveal,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../components/fx/index.js';

export function InventoryPage() {
  const { hunterData, refreshHunter, pushToast } = useHunter();
  const [inventory, setInventory] = useState({ owned: [], catalog: [] });
  const [stance, setStance] = useState('idle');
  const [previewStage, setPreviewStage] = useState(null);
  const [tab, setTab] = useState('owned');

  const loadAll = async () => {
    const data = await api.get('/inventory');
    setInventory(data || { owned: [], catalog: [] });
  };

  useEffect(() => {
    refreshHunter();
    loadAll();
  }, [refreshHunter]);

  const equipItem = async (userInventoryId) => {
    try {
      await api.post(`/equipment/equip/${userInventoryId}`, {});
      await Promise.all([refreshHunter(), loadAll()]);
      pushToast({ tone: 'blue', title: 'Zanpakuto Updated', message: 'Soul Reaper loadout and power updated.' });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Error', message: err.message });
    }
  };

  const unequipSlot = async (slotCode) => {
    await api.delete(`/equipment/${slotCode}`);
    await Promise.all([refreshHunter(), loadAll()]);
  };

  const upgradeItem = async (userInventoryId) => {
    try {
      const res = await api.post(`/inventory/${userInventoryId}/upgrade`, {});
      await Promise.all([refreshHunter(), loadAll()]);
      pushToast({ tone: 'gold', title: `Upgraded to +${res.upgradeLevel}`, message: `Spent ${res.goldSpent} Gold.` });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Upgrade Failed', message: err.message });
    }
  };

  const acquireItem = async (item) => {
    try {
      await api.post(`/inventory/acquire/${item.id}`, {});
      await Promise.all([refreshHunter(), loadAll()]);
      pushToast({ tone: 'gold', title: 'Item Acquired', message: `${item.name} added to inventory.` });
    } catch (err) {
      pushToast({ tone: 'warn', title: 'Cannot Acquire', message: err.message });
    }
  };

  const hunter = hunterData?.hunter;
  const equipped = hunterData?.equipped || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <ScrollReveal preset="scaleIn">
        <div className="grid-2">
          <SpotlightCard variant="glow" beam style={{ padding: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <div className="system-eyebrow">
                  <DecryptedText text="Zanpakuto Release Stage" />
                </div>
                <div className="system-title" style={{ fontSize: '1.1rem' }}>
                  {hunter?.hunter_name} • Stage {previewStage || hunter?.evolution_stage || 1}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                {['idle', 'combat', 'victory'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`sys-btn ${stance === s ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
                    style={{ padding: '4px 9px', fontSize: '0.72rem' }}
                    onClick={() => setStance(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <InventoryVisual
              hunter={hunter}
              equipped={equipped}
              previewStage={previewStage}
              stance={stance}
              height={360}
            />

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Preview Evolution Form:</span>
              {(hunterData?.evolutions || [{ evolution_stage: 1 }]).map((ev) => (
                <button
                  key={ev.evolution_stage}
                  type="button"
                  className={`sys-btn ${(previewStage || hunter?.evolution_stage) === ev.evolution_stage ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
                  style={{ padding: '3px 9px', fontSize: '0.72rem' }}
                  onClick={() => setPreviewStage(ev.evolution_stage)}
                >
                  Stage {ev.evolution_stage}
                </button>
              ))}
            </div>
          </SpotlightCard>

          <SpotlightCard>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 className="system-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                Equipped Loadout (9 Slots)
              </h2>
              <span className="sys-badge sys-badge--gold">
                <AnimatedNumber value={hunter?.gold || 0} suffix=" Gold" />
              </span>
            </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {Object.entries(SLOT_LABELS).map(([slotCode, label]) => {
              const eq = equipped.find((e) => e.slot_code === slotCode);
              return (
                <div
                  key={slotCode}
                  style={{
                    padding: '9px 12px',
                    borderRadius: '8px',
                    background: 'rgba(255,255,255,0.88)',
                    border: `1px solid ${eq ? RARITY_COLORS[eq.rarity] || 'var(--border-strong)' : 'var(--border-subtle)'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                      {label}
                    </div>
                    <div style={{ fontWeight: 600, color: eq ? RARITY_COLORS[eq.rarity] : 'var(--text-muted)' }}>
                      {eq ? `${eq.name}${eq.upgrade_level ? ` +${eq.upgrade_level}` : ''}` : 'Empty Slot'}
                    </div>
                  </div>
                  {eq && (
                    <button
                      type="button"
                      className="sys-btn sys-btn--ghost"
                      style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                      onClick={() => unequipSlot(slotCode)}
                    >
                      Unequip
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          </SpotlightCard>
        </div>
      </ScrollReveal>

      {/* Zanpakuto Forge and Store */}
      <HoloPanel>
        <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
          <button
            type="button"
            className={`sys-btn ${tab === 'owned' ? 'sys-btn--primary' : 'sys-btn--ghost'}`}
            onClick={() => setTab('owned')}
          >
            <Shield size={15} /> Owned Arsenal ({inventory.owned.length})
          </button>
          <button
            type="button"
            className={`sys-btn ${tab === 'store' ? 'sys-btn--gold' : 'sys-btn--ghost'}`}
            onClick={() => setTab('store')}
          >
            <ShoppingBag size={15} /> Zanpakuto Forge &amp; Store ({inventory.catalog.length})
          </button>
        </div>

        {tab === 'owned' ? (
          <div className="grid-3">
            {inventory.owned.map((item) => {
              const color = RARITY_COLORS[item.rarity] || '#E10600';
              return (
                <div
                  key={item.id}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.88)',
                    border: `1px solid ${color}66`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="sys-badge" style={{ borderColor: color, color }}>
                      {item.rarity}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {SLOT_LABELS[item.slot_code]}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700 }}>
                    {item.name} {item.upgrade_level > 0 && <span style={{ color: 'var(--gold)' }}>+{item.upgrade_level}</span>}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{item.description}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--success)', fontFamily: 'var(--font-mono)' }}>
                    {Object.entries(item.stat_bonuses || {})
                      .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
                      .join(' • ')}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                    <button
                      type="button"
                      className={`sys-btn ${item.is_equipped ? 'sys-btn--ghost' : 'sys-btn--primary'}`}
                      disabled={item.is_equipped}
                      onClick={() => equipItem(item.id)}
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    >
                      {item.is_equipped ? <><Check size={14} /> Equipped</> : 'Equip'}
                    </button>
                    <button
                      type="button"
                      className="sys-btn"
                      onClick={() => upgradeItem(item.id)}
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    >
                      <ArrowUpCircle size={14} /> Upgrade
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid-3">
            {inventory.catalog.map((item) => {
              const color = RARITY_COLORS[item.rarity] || '#E10600';
              return (
                <div
                  key={item.id}
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.88)',
                    border: `1px solid ${color}55`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="sys-badge" style={{ borderColor: color, color }}>{item.rarity}</span>
                    <span className="sys-badge sys-badge--gold">{item.gold_cost} Gold</span>
                  </div>
                  <div style={{ fontWeight: 700 }}>{item.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{item.description}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--holo-blue)' }}>
                    Unlock: {item.unlock_condition}
                  </div>
                  <button
                    type="button"
                    className="sys-btn sys-btn--gold"
                    onClick={() => acquireItem(item)}
                    style={{ marginTop: 'auto', padding: '6px 12px', fontSize: '0.8rem' }}
                  >
                    {item.is_craftable ? 'Craft / Acquire' : 'Acquire'} ({item.gold_cost}G)
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </HoloPanel>
    </div>
  );
}
