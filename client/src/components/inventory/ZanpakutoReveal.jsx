import React from 'react';
import { Sparkles, Swords, X } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { ITEM_RARITIES, ITEM_RARITY_COLORS, isGrandRarity, isUltraRarity, rarityIndex } from '../../config/itemRarity.js';

export function RarityBar({ rarity = 'common', compact = false }) {
  const level = rarityIndex(rarity);
  const color = ITEM_RARITY_COLORS[rarity] || ITEM_RARITY_COLORS.common;
  return (
    <div className={`zan-rarity ${compact ? 'zan-rarity--compact' : ''}`} aria-label={`${rarity} rarity`}>
      <div className="zan-rarity__segments" aria-hidden="true">
        {ITEM_RARITIES.map((tier, index) => <i key={tier} className={index <= level ? 'is-lit' : ''} style={index <= level ? { '--rarity-color': ITEM_RARITY_COLORS[tier] } : undefined} />)}
      </div>
      <span style={{ color }}>{rarity.replaceAll('-', ' ')}</span>
    </div>
  );
}

export function RaritySkin({ rarity = 'common', effect, className = '', children, onClick, style, ...props }) {
  const effectName = ['ice', 'fire', 'smoke', 'petals', 'lightning', 'ink', 'shadow', 'water', 'thread', 'blood', 'poison', 'sound', 'steel', 'wind', 'earth'].includes(effect) ? effect : 'spirit';
  const tierClass = isUltraRarity(rarity) ? 'ultra' : isGrandRarity(rarity) ? 'grand' : 'standard';
  const rarityClass = String(rarity).toLowerCase().replaceAll(/[^a-z0-9-]/g, '');
  return <div className={`zan-card-skin zan-card-skin--${tierClass} zan-card-skin--${effectName} zan-card-skin--rarity-${rarityClass} ${className}`} style={{ '--rarity-color': ITEM_RARITY_COLORS[rarity] || ITEM_RARITY_COLORS.common, ...style }} onClick={onClick} {...props}>{children}</div>;
}

export function ZanpakutoReveal({ item, onClose, onEquip }) {
  if (!item) return null;
  const rarity = item.rarity || 'common';
  const ultra = isUltraRarity(rarity);
  const grand = !ultra && isGrandRarity(rarity);
  const metadata = item.catalog_metadata || {};
  const classes = `zan-reveal ${ultra ? 'zan-reveal--ultra' : grand ? 'zan-reveal--grand' : ''} zan-reveal--${metadata.effect || 'spirit'}`;
  return (
    <Modal open={Boolean(item)} onClose={onClose} maxWidth={ultra ? 760 : grand ? 680 : 560} title={item.name} eyebrow={ultra ? 'LIFE-TOP · TRANSCENDENT REWARD' : grand ? `${rarity.replaceAll('-', ' ')} · GREAT RELEASE` : 'ZANPAKUTO ACQUIRED'}>
      <div className={classes}>
        <button className="zan-reveal__close" type="button" onClick={onClose} aria-label="Close reward reveal"><X size={18} /></button>
        <div className="zan-reveal__aura" aria-hidden="true" />
        <div className="zan-reveal__seal"><Swords size={ultra ? 50 : grand ? 42 : 34} /><span>斬</span></div>
        <div className="system-eyebrow">{item.catalog_metadata?.release_form || item.slot_code?.replaceAll('_', ' ')}</div>
        <h2>{item.name}</h2>
        <RarityBar rarity={rarity} />
        <p>{item.description}</p>
        {metadata.wielder && <div className="zan-reveal__wielder">WIELDER <strong>{metadata.wielder}</strong></div>}
        <div className="zan-reveal__line"><Sparkles size={14} /> Added to your Soul Reaper collection</div>
        {onEquip && <button type="button" className="sys-btn sys-btn--primary zan-reveal__equip" onClick={onEquip}>Equip Zanpakuto</button>}
        <button type="button" className="sys-btn sys-btn--ghost zan-reveal__continue" onClick={onClose}>Continue</button>
      </div>
    </Modal>
  );
}
