import React, { useMemo, useState } from 'react';
import { Check, LockKeyhole, ShoppingBag } from 'lucide-react';
import { HoloPanel } from '../common/HoloPanel.jsx';
import { RarityBar, RaritySkin } from './ZanpakutoReveal.jsx';
import { ITEM_RARITY_COLORS } from '../../config/itemRarity.js';

const CORE_SLOTS = [
  ['zanpakuto', 'Zanpakuto'],
  ['spiritual_pressure', 'Spiritual Pressure'],
  ['hado', 'Hado'],
  ['combat_skill', 'Combat Skill'],
];
const SLOT_CATEGORIES = [['all', 'All'], ...CORE_SLOTS];
const effectFor = (item) => item.catalog_metadata?.effect || item.visual_config?.effect || 'spirit';

function StoreItemCard({ item, onOpen, onAcquire }) {
  const rankLocked = item.rank_unlocked === false;
  const progressionReward = item.acquisition_mode === 'progression_reward';
  const locked = rankLocked || progressionReward;
  const rarityColor = ITEM_RARITY_COLORS[item.rarity] || '#aeb7c2';
  return (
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
        <div className="zan-item-card__cost">{progressionReward ? 'PROGRESSION REWARD' : `${Number(item.gold_cost).toLocaleString()} G`}</div>
      </div>
      <div className="store-item-unlock" style={{ color: locked ? '#73737a' : '#5b4a18' }}>
        <span>{rankLocked ? `Rank ${item.required_rank_order} required` : progressionReward ? 'Claim through progression' : item.rank_unlocked ? 'Rank unlocked · coin purchase' : item.unlock_condition}</span>
        {locked ? <LockKeyhole size={15} /> : <ShoppingBag size={15} />}
      </div>
      {!item.owned && !locked && !progressionReward && <button type="button" className="sys-btn sys-btn--gold" style={{ width: '100%' }} onClick={() => onAcquire(item)}>Acquire for {Number(item.gold_cost).toLocaleString()} Gold</button>}
      {item.owned && <span className="sys-badge sys-badge--success" style={{ alignSelf: 'flex-start' }}><Check size={13} /> Collected</span>}
      {locked && <div className="zan-item-card__lock-overlay" aria-hidden="true"><span><LockKeyhole size={19} />{progressionReward ? 'PROGRESSION REWARD' : `UNLOCK AT RANK ${item.required_rank_order}`}</span></div>}
    </RaritySkin>
  );
}

export function StoreCatalog({ catalog = [], loading = false, error = '', onRetry, onAcquire, onOpen }) {
  const [slot, setSlot] = useState('all');
  const visibleCatalog = useMemo(() => catalog.filter((item) => slot === 'all' || item.slot_code === slot), [catalog, slot]);
  return (
    <HoloPanel>
      {error && <div role="alert" className="store-error"><span>Store could not load: {error}</span><button type="button" className="sys-btn sys-btn--ghost" onClick={onRetry}>Retry</button></div>}
      <div className="store-catalog-heading">
        <div><div className="system-eyebrow">Canon releases · ranked arsenal</div><h2 className="system-title">The Forge <span>{visibleCatalog.length} shown</span></h2></div>
        <div className="zan-shop-filters">{SLOT_CATEGORIES.map(([code, label]) => <button key={code} type="button" className={`sys-btn ${slot === code ? 'sys-btn--gold' : 'sys-btn--ghost'}`} onClick={() => setSlot(code)}>{label}</button>)}</div>
      </div>
      {loading && catalog.length === 0 ? <div className="store-empty">Opening the Soul Society armory…</div> : visibleCatalog.length ? <div className="zan-item-grid">{visibleCatalog.map((item) => <StoreItemCard key={item.id} item={item} onOpen={onOpen} onAcquire={onAcquire} />)}</div> : !error && <div className="store-empty">No items are available in this category yet.</div>}
    </HoloPanel>
  );
}
