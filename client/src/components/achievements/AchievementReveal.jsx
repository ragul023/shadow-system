import React from 'react';
import { Award, BookOpen, CheckCircle2, Coins, Compass, Crown, DoorOpen, Flame, Flag, Globe, Heart, Package, ScrollText, Swords, Sword, Target, Timer, Trophy } from 'lucide-react';
import { ITEM_RARITY_COLORS, isGrandRarity, isUltraRarity } from '../../config/itemRarity.js';
import { RarityBar, RaritySkin } from '../inventory/ZanpakutoReveal.jsx';
import { Modal } from '../common/Modal.jsx';

const ICONS = { Award, BookOpen, CheckCircle2, Coins, Compass, Crown, DoorOpen, Flame, Flag, Globe, Heart, Package, ScrollText, Swords, Sword, Target, Timer, Trophy };
const EFFECTS = {
  common: 'steel', rare: 'water', mythic: 'smoke', epic: 'fire', legendary: 'lightning',
  marvelous: 'petals', 'mystic-marvelous': 'shadow', 'god-like': 'ink', almighty: 'lightning', 'life-top': 'spirit',
};

export function AchievementReveal({ achievement, open = true, onClose, onClaim, claiming = false, error = '' }) {
  if (!achievement) return null;
  const rarity = String(achievement.rarity || 'common').toLowerCase();
  const tierClass = isUltraRarity(rarity) ? 'achievement-super-card--ultra' : isGrandRarity(rarity) ? 'achievement-super-card--grand' : '';
  const Icon = ICONS[achievement.icon] || Award;
  const claimable = !achievement.claimed_at && Boolean(onClaim);
  const criteria = achievement.criteria || {};
  const effect = EFFECTS[rarity] || 'spirit';

  return (
    <Modal open={open} onClose={onClose} maxWidth={isUltraRarity(rarity) ? 760 : isGrandRarity(rarity) ? 680 : 580} title={achievement.name} eyebrow={`${rarity.replaceAll('-', ' ')} achievement`}>
      <RaritySkin rarity={rarity} effect={effect} className={`achievement-super-card ${tierClass}`}>
        <div className="achievement-super-card__aura" aria-hidden="true" />
        <div className="achievement-super-card__seal" style={{ color: ITEM_RARITY_COLORS[rarity] || '#fff' }}><Icon size={isUltraRarity(rarity) ? 64 : 50} strokeWidth={1.5} /></div>
        <div className="system-eyebrow">SOUL SOCIETY · ACHIEVEMENT RECORD</div>
        <h2>{achievement.name}</h2>
        <RarityBar rarity={rarity} />
        <p>{achievement.description}</p>
        <div className="achievement-super-card__condition">REWARD<strong>{Number(achievement.xp_reward || 0).toLocaleString()} XP / {Number(achievement.currency_reward || 0).toLocaleString()} Gold</strong></div>
        {criteria.threshold != null && criteria.activity && <div className="achievement-super-card__condition">VERIFIED ACTIVITY<strong>{Number(criteria.threshold).toLocaleString()} {criteria.activity}</strong></div>}
        <div className="achievement-super-card__footer">
          {achievement.claimed_at ? <span><CheckCircle2 size={16} /> Collected in Gallery</span> : claimable ? <span>Claim this record to add it to your collection.</span> : <span>Unlocked · Awaiting claim</span>}
        </div>
        {error && <p role="alert" className="achievement-super-card__error">{error}</p>}
        {claimable && <button type="button" className="sys-btn sys-btn--primary achievement-super-card__claim" disabled={claiming} onClick={onClaim}>{claiming ? 'Claiming…' : 'Claim Achievement'}</button>}
        {onClose && <button type="button" className="sys-btn sys-btn--ghost achievement-super-card__close" onClick={onClose}>{claimable ? 'Claim Later' : 'Close Card'}</button>}
      </RaritySkin>
    </Modal>
  );
}
