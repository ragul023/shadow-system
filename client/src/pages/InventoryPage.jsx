import React, { useEffect, useMemo, useState } from 'react';
import { Check, LockKeyhole, ShoppingBag, Shield, Sparkles, Swords } from 'lucide-react';
import { RARITY_COLORS } from '../config/constants.js';
import { useHunter } from '../context/HunterContext.jsx';
import { api } from '../services/apiClient.js';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { InventoryVisual } from '../components/visuals/InventoryVisual.jsx';
import { RarityBar, RaritySkin, ZanpakutoReveal } from '../components/inventory/ZanpakutoReveal.jsx';
import { ZanpakutoDetail } from '../components/inventory/ZanpakutoDetail.jsx';
import { ITEM_RARITY_COLORS } from '../config/itemRarity.js';

const CORE_SLOTS = [
  ['zanpakuto', 'Zanpakuto', 'Your named blade and release form'],
  ['spiritual_pressure', 'Spiritual Pressure', 'Reiatsu style and control'],
  ['hado', 'Hado', 'Kido arts and spellcraft'],
  ['combat_skill', 'Combat Skill', 'Zanjutsu, Hohō, Hakuda, and more'],
];
const SLOT_CATEGORIES = [['all', 'All'], ...CORE_SLOTS.map(([code, name]) => [code, name])];
const effectFor = (item) => item.catalog_metadata?.effect || item.visual_config?.effect || 'spirit';

function StoreItemCard({ item, onOpen, onAcquire }) {
  const rankLocked = item.rank_unlocked === false;
  const isReward = item.acquisition_mode === 'progression_reward';
  const locked = rankLocked || isReward;
  const rarityColor = ITEM_RARITY_COLORS[item.rarity] || '#aeb7c2';
  const card = (
    <RaritySkin rarity={item.rarity} effect={effectFor(item)} className={`zan-item-card zan-item-card--store ${rankLocked ? 'zan-item-card--locked' : ''}`}>
      <div className="zan-item-card__top">
        <span className="zan-item-card__seal">???</span>
        <span className="sys-badge" style={{ borderColor: rarityColor, color: rarityColor }}>{item.catalog_metadata?.release_form || item.slot_code.replaceAll('_', ' ')}</span>
      </div>
      <div>
        <button type="button" className="zan-item-card__name" style={{ border: 0, padding: 0, background: 'none', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => onOpen(item)}>{item.name}</button>
        {item.catalog_metadata?.wielder && <div className="zan-item-card__wielder">{item.catalog_metadata.wielder}</div>}
      </div>
      <div className="zan-item-card__desc">{item.description}</div>
      <div className="zan-item-card__footer">
        <RarityBar rarity={item.rarity} compact />
        <div className="zan-item-card__cost">{isReward ? 'PROGRESSION REWARD' : `${Number(item.gold_cost).toLocaleString()} G`}</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, color: locked ? '#73737a' : '#5b4a18', fontSize: '.69rem', fontWeight: 750, textTransform: 'uppercase' }}>
        <span>{rankLocked ? `Rank ${item.required_rank_order} required` : isReward ? 'Claim through progression' : item.rank_unlocked ? 'Rank unlocked ? coin purchase' : item.unlock_condition}</span>
        {locked ? <LockKeyhole size={15} /> : <ShoppingBag size={15} />}
      </div>
      {!item.owned && !locked && !isReward && <button type="button" className="sys-btn sys-btn--gold" style={{ width: '100%' }} onClick={() => onAcquire(item)}>Acquire for {Number(item.gold_cost).toLocaleString()} Gold</button>}
      {item.owned && <span className="sys-badge sys-badge--success" style={{ alignSelf: 'flex-start' }}><Check size={13} /> Collected</span>}
      {locked && <div className="zan-item-card__lock-overlay" aria-hidden="true"><span><LockKeyhole size={19} />{isReward ? 'PROGRESSION REWARD' : `UNLOCK AT RANK ${item.required_rank_order}`}</span></div>}
    </RaritySkin>
  );

  return card;
}

export function InventoryPage() {
  const { hunterData, refreshHunter, pushToast } = useHunter();
  const [inventory, setInventory] = useState({ owned: [], catalog: [] });
  const [inventoryError, setInventoryError] = useState('');
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [stance, setStance] = useState('idle');
  const [previewStage, setPreviewStage] = useState(null);
  const [tab, setTab] = useState('store');
  const [storeSlot, setStoreSlot] = useState('all');
  const [revealedItem, setRevealedItem] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const loadAll = async () => {
    setInventoryLoading(true);
    try {
      const data = await api.get('/inventory');
      setInventory(data || { owned: [], catalog: [] });
      setInventoryError('');
    } catch (error) {
      setInventoryError(error.message || 'Could not load the store catalog.');
      throw error;
    } finally {
      setInventoryLoading(false);
    }
  };
  useEffect(() => { refreshHunter(); loadAll().catch(() => {}); }, [refreshHunter]);

  const equipItem = async (userInventoryId) => {
    try {
      await api.post(`/equipment/equip/${userInventoryId}`, {});
      await Promise.all([refreshHunter(), loadAll()]);
      pushToast({ tone: 'blue', title: 'Loadout Released', message: 'Your four-slot Soul Reaper loadout is updated.' });
      setRevealedItem(null);
    } catch (error) { pushToast({ tone: 'warn', title: 'Cannot Equip', message: error.message }); }
  };
  const unequip = async (slot) => {
    try { await api.delete(`/equipment/${slot}`); await Promise.all([refreshHunter(), loadAll()]); }
    catch (error) { pushToast({ tone: 'warn', title: 'Could Not Unequip', message: error.message }); }
  };
  const acquireItem = async (item) => {
    try {
      const result = await api.post(`/inventory/acquire/${item.id}`, {});
      await Promise.all([refreshHunter(), loadAll()]);
      setSelectedItem(null);
      setRevealedItem({ ...result.item, userInventoryId: result.inventoryItem?.id });
    } catch (error) { pushToast({ tone: 'warn', title: 'Cannot Acquire', message: error.message }); }
  };

  const hunter = hunterData?.hunter;
  const equipped = hunterData?.equipped || [];
  const visibleCatalog = useMemo(() => inventory.catalog.filter((item) => storeSlot === 'all' || item.slot_code === storeSlot), [inventory.catalog, storeSlot]);
  const zanpakutoCount = inventory.catalog.filter((item) => item.slot_code === 'zanpakuto').length;
  const zanpakutoOwned = inventory.owned.filter((item) => item.slot_code === 'zanpakuto').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header className="zan-store-hero">
        <div className="system-eyebrow" style={{ color: '#f4c45e' }}>SOUL SOCIETY · SEALED ARSENAL</div>
        <h1>Zanpakutō Forge</h1>
        <p>Discover the blades, reiatsu disciplines, Kidō, and combat arts of the Soul Reapers. Releases open with your progression; most are purchased with Gold.</p>
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginTop: 17 }}>
          <span className="sys-badge sys-badge--gold"><Sparkles size={14} /> {zanpakutoOwned} / {zanpakutoCount} Zanpakutō collected</span>
          <span className="sys-badge">{inventory.catalog.length} artifacts in the forge</span>
          <span className="sys-badge sys-badge--gold">{Number(hunter?.gold || 0).toLocaleString()} Gold</span>
        </div>
      </header>

      <HoloPanel variant="shadow">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <div><div className="system-eyebrow">Four release channels</div><h2 className="system-title" style={{ margin: '4px 0 0', fontSize: '1.1rem' }}>Equipped Loadout</h2></div>
          <span className="sys-badge">Exactly 4 slots</span>
        </div>
        <div className="zan-loadout-grid">
          {CORE_SLOTS.map(([slot, label, hint]) => {
            const current = equipped.find((item) => item.slot_code === slot);
            return <div className="zan-loadout-slot" key={slot} style={{ borderColor: current ? `${RARITY_COLORS[current.rarity] || '#e10600'}88` : undefined }}>
              <div><div className="zan-loadout-slot__name">{label}</div><div className="zan-loadout-slot__item" style={{ color: current ? RARITY_COLORS[current.rarity] : undefined }}>{current?.name || 'Unbound'}</div>{!current && <div style={{ color: '#777', fontSize: '.68rem', marginTop: 4 }}>{hint}</div>}</div>
              {current && <button type="button" className="sys-btn sys-btn--ghost" style={{ padding: '5px 9px', alignSelf: 'flex-start', marginTop: 9 }} onClick={() => unequip(slot)}>Unequip</button>}
            </div>;
          })}
        </div>
      </HoloPanel>

      <div className="grid-2">
        <HoloPanel variant="glow" style={{ padding: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}><div className="system-eyebrow">Release preview</div><div style={{ display: 'flex', gap: 5 }}>{['idle','combat','victory'].map((mode) => <button key={mode} type="button" className={`sys-btn ${stance === mode ? 'sys-btn--primary' : 'sys-btn--ghost'}`} style={{ padding: '5px 8px', fontSize: '.68rem' }} onClick={() => setStance(mode)}>{mode}</button>)}</div></div>
          <InventoryVisual hunter={hunter} equipped={equipped} previewStage={previewStage} stance={stance} height={300} />
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 9 }}>
            {(hunterData?.evolutions || []).map((entry) => <button key={entry.evolution_stage} type="button" className={`sys-btn ${(previewStage || hunter?.evolution_stage) === entry.evolution_stage ? 'sys-btn--primary' : 'sys-btn--ghost'}`} style={{ padding: '4px 8px', fontSize: '.67rem' }} onClick={() => setPreviewStage(entry.evolution_stage)}>Stage {entry.evolution_stage}</button>)}
          </div>
        </HoloPanel>
        <HoloPanel>
          <div className="system-eyebrow">Your armory</div>
          <h2 className="system-title" style={{ fontSize: '1.3rem', margin: '6px 0 10px' }}>Collection &amp; Store</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '.85rem', lineHeight: 1.55 }}>The best blades are earned through the ranks. Most other releases become available to purchase once your Soul Reaper progression reaches their seal.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
            <button type="button" className={`sys-btn ${tab === 'store' ? 'sys-btn--primary' : 'sys-btn--ghost'}`} onClick={() => setTab('store')}><ShoppingBag size={15} /> Store · {inventory.catalog.length}</button>
            <button type="button" className={`sys-btn ${tab === 'owned' ? 'sys-btn--primary' : 'sys-btn--ghost'}`} onClick={() => setTab('owned')}><Shield size={15} /> Owned · {inventory.owned.length}</button>
          </div>
        </HoloPanel>
      </div>

      {tab === 'store' ? <HoloPanel>
        {inventoryError && <div role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 14px', marginBottom: 14, borderRadius: 10, border: '1px solid #ef444488', background: '#7f1d1d33', color: 'var(--text-primary)' }}><span>Store could not load: {inventoryError}</span><button type="button" className="sys-btn sys-btn--ghost" onClick={() => loadAll().catch(() => {})}>Retry</button></div>}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 10, flexWrap: 'wrap', marginBottom: 13 }}><div><div className="system-eyebrow">Canon releases · ranked arsenal</div><h2 className="system-title" style={{ margin: '4px 0 0', fontSize: '1.2rem' }}>The Forge <span style={{ color: 'var(--text-muted)', fontSize: '.76rem' }}>{visibleCatalog.length} shown</span></h2></div><div className="zan-shop-filters">{SLOT_CATEGORIES.map(([code,label]) => <button key={code} type="button" className={`sys-btn ${storeSlot === code ? 'sys-btn--gold' : 'sys-btn--ghost'}`} style={{ padding: '6px 10px', fontSize: '.7rem' }} onClick={() => setStoreSlot(code)}>{label}</button>)}</div></div>
        {inventoryLoading && inventory.catalog.length === 0 ? <div style={{ color: 'var(--text-secondary)', padding: '18px 4px' }}>Loading the Soul Society armory…</div> : visibleCatalog.length ? <div className="zan-item-grid">{visibleCatalog.map((item) => <StoreItemCard key={item.id} item={item} onOpen={setSelectedItem} onAcquire={acquireItem} />)}</div> : !inventoryError && <div style={{ color: 'var(--text-secondary)', padding: '18px 4px' }}>No items are available in this category yet.</div>}
      </HoloPanel> : <HoloPanel>
        <div className="system-eyebrow">Bound blades &amp; disciplines</div><h2 className="system-title" style={{ margin: '5px 0 14px', fontSize: '1.2rem' }}>Owned Arsenal</h2>
        {inventory.owned.length === 0 ? <div style={{ color: 'var(--text-secondary)' }}>Your collection is empty. The forge is waiting.</div> : <div className="zan-item-grid">{inventory.owned.map((item) => {
          const equipable = CORE_SLOTS.some(([slot]) => item.slot_code === slot);
          return <RaritySkin key={item.id} rarity={item.rarity} effect={effectFor(item)} className="zan-item-card">
            <div className="zan-item-card__top"><span className="zan-item-card__seal">斬</span><RarityBar rarity={item.rarity} compact /></div>
            <div className="zan-item-card__name">{item.name}</div><div className="zan-item-card__wielder">{item.catalog_metadata?.wielder || CORE_SLOTS.find(([slot]) => slot === item.slot_code)?.[1] || 'Legacy collection item'}</div>
            <div className="zan-item-card__desc">{item.description}</div>
            <div style={{ marginTop: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>{equipable ? <button type="button" className="sys-btn sys-btn--primary" disabled={item.is_equipped} onClick={() => equipItem(item.id)}>{item.is_equipped ? <><Check size={14} /> Equipped</> : 'Equip'}</button> : <span className="sys-badge">Kept in legacy collection</span>}</div>
          </RaritySkin>;
        })}</div>}
      </HoloPanel>}

      <ZanpakutoReveal item={revealedItem} onClose={() => setRevealedItem(null)} onEquip={revealedItem?.userInventoryId ? () => equipItem(revealedItem.userInventoryId) : null} />
      <ZanpakutoDetail item={selectedItem} onClose={() => setSelectedItem(null)} onAcquire={acquireItem} currentRankOrder={hunter?.rank_order || 1} />
    </div>
  );
}
