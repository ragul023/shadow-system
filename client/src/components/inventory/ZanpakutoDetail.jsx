import React from 'react';
import { Check, LockKeyhole, ShoppingBag, Swords } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { RarityBar } from './ZanpakutoReveal.jsx';
import { ITEM_RARITY_COLORS } from '../../config/itemRarity.js';

export function ZanpakutoDetail({ item, onClose, onAcquire, owned = false, currentRankOrder = 1 }) {
  if (!item) return null;
  const meta = item.catalog_metadata || {};
  const isZanpakuto = item.slot_code === 'zanpakuto';
  const rankLocked = item.rank_unlocked === false || Number(currentRankOrder) < Number(item.required_rank_order || 1);
  const progressionReward = item.acquisition_mode === 'progression_reward';
  const color = ITEM_RARITY_COLORS[item.rarity] || '#c2c6cc';
  return (
    <Modal open={Boolean(item)} onClose={onClose} maxWidth={720} title={item.name} eyebrow={isZanpakuto ? 'ZANPAKUTO · CANON COLLECTION' : 'SOUL REAPER ARSENAL'}>
      <div className={`zan-detail zan-detail--${meta.effect || 'spirit'}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="zan-item-card__seal" style={{ width: 58, height: 58, flexShrink: 0, '--rarity-color': color }}>斬</div>
          <div style={{ minWidth: 0 }}><div className="system-eyebrow" style={{ color }}>{meta.release_form || item.slot_code?.replaceAll('_', ' ')}</div><h3>{item.name}</h3><div style={{ color: 'rgba(255,255,255,.68)', fontSize: '.82rem' }}>{meta.wielder || item.set_name || 'Soul Reaper arsenal'}</div></div>
        </div>
        <div style={{ maxWidth: 300, marginTop: 15 }}><RarityBar rarity={item.rarity} /></div>
        <p>{meta.canon_note || item.description}</p>
        {isZanpakuto && <div className="zan-detail__facts">
          <div className="zan-detail__fact"><small>Wielder</small>{meta.wielder || 'Unknown'}</div>
          <div className="zan-detail__fact"><small>Squad / affiliation</small>{meta.squad || 'Gotei 13'}</div>
          <div className="zan-detail__fact"><small>Release command</small>{meta.release_command || 'Not stated in the anime'}</div>
          <div className="zan-detail__fact"><small>Canon power placement</small>{meta.power_tier ? `${meta.power_tier} · ${meta.power_rating}/100` : 'Canon profile'}</div>
          <div className="zan-detail__fact"><small>Ability shown</small>{meta.ability || item.description}</div>
          <div className="zan-detail__fact"><small>Canon status</small>{meta.canon_status || 'Shown in the Bleach anime'}</div>
        </div>}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
          <span className="sys-badge" style={{ color }}>{rankLocked ? <><LockKeyhole size={14} /> Rank {item.required_rank_order} required</> : owned ? <><Check size={14} /> Collected</> : progressionReward ? 'Progression reward' : `${Number(item.gold_cost || 0).toLocaleString()} Gold`}</span>
          {!owned && !rankLocked && !progressionReward && onAcquire && <button type="button" className="sys-btn sys-btn--gold" onClick={() => onAcquire(item)}><ShoppingBag size={15} /> Acquire for {Number(item.gold_cost).toLocaleString()} Gold</button>}
          {progressionReward && <span className="sys-badge sys-badge--gold"><Swords size={14} /> Earn through progression</span>}
        </div>
      </div>
    </Modal>
  );
}
