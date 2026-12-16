import React, { useEffect, useState } from 'react';
import { Check, ChevronRight, Shield, ShoppingBag, Swords } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RARITY_COLORS } from '../config/constants.js';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { InventoryVisual } from '../components/visuals/InventoryVisual.jsx';
import { RarityBar, RaritySkin } from '../components/inventory/ZanpakutoReveal.jsx';

const CORE_SLOTS = [
  ['zanpakuto', 'Zanpakuto', 'Your named blade and release form'],
  ['spiritual_pressure', 'Spiritual Pressure', 'Reiatsu style and control'],
  ['hado', 'Hado', 'Kido arts and spellcraft'],
  ['combat_skill', 'Combat Skill', 'Zanjutsu, Hoho, Hakuda, and more'],
];
const effectFor = (item) => item.catalog_metadata?.effect || item.visual_config?.effect || 'spirit';

export function InventoryPage() {
  const { hunterData, refreshHunter, pushToast } = useHunter();
  const [inventory, setInventory] = useState({ owned: [], catalog: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stance, setStance] = useState('idle');
  const [previewStage, setPreviewStage] = useState(null);

  const loadInventory = async () => {
    setLoading(true);
    try {
      const data = await api.get('/inventory');
      setInventory(data || { owned: [], catalog: [] });
      setError('');
    } catch (loadError) { setError(loadError.message || 'Could not load your collection.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { void refreshHunter(); void loadInventory(); }, [refreshHunter]);

  const equipItem = async (userInventoryId) => {
    try {
      await api.post(`/equipment/equip/${userInventoryId}`, {});
      await Promise.all([refreshHunter(), loadInventory()]);
      pushToast({ tone: 'blue', title: 'Loadout Released', message: 'Your four-slot Soul Reaper loadout is updated.' });
    } catch (equipError) { pushToast({ tone: 'warn', title: 'Cannot Equip', message: equipError.message }); }
  };
  const unequip = async (slot) => {
    try { await api.delete(`/equipment/${slot}`); await Promise.all([refreshHunter(), loadInventory()]); }
    catch (equipError) { pushToast({ tone: 'warn', title: 'Could Not Unequip', message: equipError.message }); }
  };

  const hunter = hunterData?.hunter;
  const equipped = hunterData?.equipped || [];
  const owned = inventory.owned;
  const ownedZanpakuto = owned.filter((item) => item.slot_code === 'zanpakuto').length;
  const equippedStatBonus = equipped.reduce((total, item) => {
    const itemBonus = Object.values(item.stat_bonuses || {}).reduce((sum, value) => sum + Number(value || 0), 0);
    return total + itemBonus * (1 + Number(item.upgrade_level || 0) * 0.15);
  }, 0);
  const rewardBonusPercent = Math.min(50, Math.max(0, equippedStatBonus));
  const rewardBonusLabel = Number.isInteger(rewardBonusPercent) ? String(rewardBonusPercent) : rewardBonusPercent.toFixed(1);

  return (
    <div className="zanpakuto-page">
      <header className="zan-store-hero zanpakuto-page__hero">
        <div className="system-eyebrow">SOUL SOCIETY · YOUR RELEASE</div>
        <h1>Zanpakuto &amp; Arsenal</h1>
        <p>Your collected blades and disciplines, your four equipped release channels, and a preview of your current form.</p>
        <div className="store-page__stats">
          <span className="sys-badge sys-badge--gold"><Swords size={14} /> {ownedZanpakuto} Zanpakuto collected</span>
          <span className="sys-badge"><Shield size={14} /> {owned.length} owned artifacts</span>
          <Link to="/store" className="sys-btn sys-btn--gold"><ShoppingBag size={15} /> Visit Store <ChevronRight size={15} /></Link>
        </div>
      </header>

      <HoloPanel variant="shadow">
        <div className="zanpakuto-section-heading"><div><div className="system-eyebrow">Four release channels</div><h2 className="system-title">Equipped Loadout</h2></div><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><span className="sys-badge">Exactly 4 slots</span><span className="sys-badge sys-badge--gold">+{rewardBonusLabel}% XP / Gold</span></div></div>
        <div className="zan-loadout-grid">
          {CORE_SLOTS.map(([slot, label, hint]) => {
            const current = equipped.find((item) => item.slot_code === slot);
            return <div className="zan-loadout-slot" key={slot} style={{ borderColor: current ? `${RARITY_COLORS[current.rarity] || '#e10600'}88` : undefined }}>
              <div><div className="zan-loadout-slot__name">{label}</div><div className="zan-loadout-slot__item" style={{ color: current ? RARITY_COLORS[current.rarity] : undefined }}>{current?.name || 'Unbound'}</div>{!current && <div className="zanpakuto-page__hint">{hint}</div>}</div>
              {current && <button type="button" className="sys-btn sys-btn--ghost" onClick={() => unequip(slot)}>Unequip</button>}
            </div>;
          })}
        </div>
      </HoloPanel>

      <div className="grid-2 zanpakuto-page__showcase">
        <HoloPanel variant="glow" className="zanpakuto-page__preview">
          <div className="zanpakuto-section-heading"><div><div className="system-eyebrow">Your current spiritual form</div><h2 className="system-title">Release Preview</h2></div>
            <div className="zanpakuto-page__stances">{['idle', 'combat', 'victory'].map((mode) => <button key={mode} type="button" className={`sys-btn ${stance === mode ? 'sys-btn--primary' : 'sys-btn--ghost'}`} onClick={() => setStance(mode)}>{mode}</button>)}</div>
          </div>
          <InventoryVisual hunter={hunter} equipped={equipped} previewStage={previewStage} stance={stance} height={300} />
          <div className="zanpakuto-page__stages">{(hunterData?.evolutions || []).map((entry) => <button key={entry.evolution_stage} type="button" className={`sys-btn ${(previewStage || hunter?.evolution_stage) === entry.evolution_stage ? 'sys-btn--primary' : 'sys-btn--ghost'}`} onClick={() => setPreviewStage(entry.evolution_stage)}>Stage {entry.evolution_stage}</button>)}</div>
        </HoloPanel>
        <HoloPanel>
          <div className="system-eyebrow">Soul Reaper armory</div>
          <h2 className="system-title zanpakuto-page__collection-title">Collected Arsenal</h2>
          {error && <div className="store-error" role="alert"><span>{error}</span><button type="button" className="sys-btn sys-btn--ghost" onClick={loadInventory}>Retry</button></div>}
          {loading && owned.length === 0 ? <div className="store-empty">Opening your collection…</div> : owned.length ? (
            <div className="zan-item-grid zanpakuto-page__owned-grid">
              {owned.map((item) => {
                const equipable = CORE_SLOTS.some(([slot]) => item.slot_code === slot);
                return <RaritySkin key={item.id} rarity={item.rarity} effect={effectFor(item)} className="zan-item-card">
                  <div className="zan-item-card__top"><span className="zan-item-card__seal">斬</span><RarityBar rarity={item.rarity} compact /></div>
                  <div className="zan-item-card__name">{item.name}</div>
                  <div className="zan-item-card__wielder">{item.catalog_metadata?.wielder || CORE_SLOTS.find(([slot]) => slot === item.slot_code)?.[1] || 'Legacy collection item'}</div>
                  <div className="zan-item-card__desc">{item.description}</div>
                  <div className="zanpakuto-page__owned-action">{equipable ? <button type="button" className="sys-btn sys-btn--primary" disabled={item.is_equipped} onClick={() => equipItem(item.id)}>{item.is_equipped ? <><Check size={14} /> Equipped</> : 'Equip'}</button> : <span className="sys-badge">Legacy collection</span>}</div>
                </RaritySkin>;
              })}
            </div>
          ) : <div className="store-empty">Your collection is empty. Visit the Store to discover available releases.</div>}
        </HoloPanel>
      </div>
    </div>
  );
}
