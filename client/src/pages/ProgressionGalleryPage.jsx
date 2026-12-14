import React, { useCallback, useEffect, useState } from 'react';
import { Award, Image, ShieldCheck, Swords, Search, LockKeyhole } from 'lucide-react';
import { api } from '../services/apiClient.js';
import { bleachRank } from '../config/bleachTheme.js';
import { notifyProfileIconChanged, progressionRewardAssets } from '../config/progressionRewards.js';
import { useHunter } from '../context/HunterContext.jsx';
import { HoloPanel } from '../components/common/HoloPanel.jsx';
import { BossIcon } from '../components/bosses/BossIcon.jsx';
import { bossIconPath } from '../config/bossIcons.js';
import { characterRarity } from '../config/characterRarity.js';
import { RarityBar, RaritySkin, ZanpakutoReveal } from '../components/inventory/ZanpakutoReveal.jsx';
import { ZanpakutoDetail } from '../components/inventory/ZanpakutoDetail.jsx';
import { ITEM_RARITY_COLORS } from '../config/itemRarity.js';
import { AchievementReveal } from '../components/achievements/AchievementReveal.jsx';

export function ProgressionGalleryPage() {
  const { pushToast, refreshHunter, hunterData } = useHunter();
  const [gallery, setGallery] = useState({ ranks: [], claims: [], bosses: [], zanpakutos: [], achievements: [] });
  const [loading, setLoading] = useState(true);
  const [selectedBlade, setSelectedBlade] = useState(null);
  const [revealedItem, setRevealedItem] = useState(null);
  const [bladeSearch, setBladeSearch] = useState('');
  const [releaseFilter, setReleaseFilter] = useState('all');
  const [selectedAchievement, setSelectedAchievement] = useState(null);

  const loadGallery = useCallback(async () => {
    try {
      const [rankResult, bossResult, inventoryResult, achievementResult] = await Promise.allSettled([api.get('/ranks'), api.get('/bosses'), api.get('/inventory'), api.get('/achievements')]);
      setGallery((current) => ({
        ranks: rankResult.status === 'fulfilled' ? rankResult.value.ranks || [] : current.ranks,
        claims: rankResult.status === 'fulfilled' ? rankResult.value.claims || [] : current.claims,
        bosses: bossResult.status === 'fulfilled' ? bossResult.value || [] : current.bosses,
        zanpakutos: inventoryResult.status === 'fulfilled' ? inventoryResult.value?.catalog?.filter((item) => item.slot_code === 'zanpakuto' && item.owned) || [] : current.zanpakutos,
        achievements: achievementResult.status === 'fulfilled' ? achievementResult.value || [] : current.achievements,
      }));
    } catch {
      // Keep the gallery usable when the network is temporarily unavailable.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGallery();
    window.addEventListener('focus', loadGallery);
    window.addEventListener('achievements-updated', loadGallery);
    return () => { window.removeEventListener('focus', loadGallery); window.removeEventListener('achievements-updated', loadGallery); };
  }, [loadGallery]);

  const equipBadge = async (code) => {
    try {
      await api.post(`/ranks/${code}/equip`);
      notifyProfileIconChanged(code);
      await loadGallery();
      pushToast({ tone: 'blue', title: 'Profile Badge Equipped', message: 'Your gallery form is now your profile badge.' });
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Equip Badge', message: error.message });
    }
  };

  const claimedForms = gallery.claims
    .map((claim) => ({
      ...claim,
      rank: gallery.ranks.find((rank) => rank.code === claim.rank_code),
    }))
    .filter((claim) => claim.rank);
  const defeatedBosses = gallery.bosses.filter((boss) => Boolean(boss.user_defeated_at));
  const unlockedAchievements = gallery.achievements || [];
  const collectedCodes = new Set((gallery.zanpakutos || []).filter((item) => item.owned).map((item) => item.code));
  const collectedCount = collectedCodes.size;
  const filteredBlades = (gallery.zanpakutos || []).filter((item) => {
    const release = String(item.catalog_metadata?.release_form || '').toLowerCase();
    const matchesRelease = releaseFilter === 'all' || release.includes(releaseFilter);
    const needle = bladeSearch.trim().toLowerCase();
    return matchesRelease && (!needle || `${item.name} ${item.catalog_metadata?.wielder || ''}`.toLowerCase().includes(needle));
  });
  const acquireBlade = async (item) => {
    try {
      const result = await api.post(`/inventory/acquire/${item.id}`, {});
      setSelectedBlade(null);
      await Promise.all([loadGallery(), refreshHunter()]);
      setRevealedItem({ ...result.item, userInventoryId: result.inventoryItem?.id });
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Acquire Zanpakuto', message: error.message });
    }
  };

  const claimAchievement = async (achievement) => {
    try {
      await api.post(`/achievements/${achievement.id}/claim`, {});
      setSelectedAchievement(null);
      await loadGallery();
      pushToast({ tone: 'gold', title: 'Achievement Claimed', message: `${achievement.name} was added to your collection.` });
    } catch (error) {
      pushToast({ tone: 'warn', title: 'Could Not Claim Achievement', message: error.message });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <HoloPanel variant="glow">
        <div className="system-eyebrow">Soul Reaper Collection</div>
        <h1 className="system-title" style={{ margin: '4px 0 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Image size={23} color="var(--holo-blue)" /> Gallery
        </h1>
        <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)' }}>
          Claimed progression forms, their artwork, and the badge equipped on your profile.
        </p>
      </HoloPanel>

      {loading ? (
        <HoloPanel><div style={{ color: 'var(--text-secondary)' }}>Loading your collection…</div></HoloPanel>
      ) : claimedForms.length === 0 ? (
        <HoloPanel>
          <div style={{ textAlign: 'center', padding: '28px 12px' }}>
            <Image size={34} color="var(--text-muted)" />
            <h2 className="system-title" style={{ fontSize: '1.15rem' }}>Your gallery is waiting</h2>
            <p style={{ color: 'var(--text-secondary)' }}>Claim an available form from the Soul Reaper Profile progression ladder to add its artwork here.</p>
          </div>
        </HoloPanel>
      ) : (
        <div className="grid-3 progression-gallery-grid">
          {claimedForms.map(({ rank: rawRank, rank_code: code, claimed_at: claimedAt, is_equipped: equipped }) => {
            const rank = { ...rawRank, ...bleachRank(rawRank.code, rawRank.name, rawRank.title) };
            const art = progressionRewardAssets(code);
            return (
              <HoloPanel key={code} className="progression-gallery-card" style={{ padding: '12px', overflow: 'hidden' }}>
                <div style={{ aspectRatio: '9 / 16', width: '100%', overflow: 'hidden', borderRadius: '9px', background: '#111' }}>
                  <img src={art.image} alt={`${rank.name} artwork`} loading="lazy" style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '12px' }}>
                  <img src={art.icon} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="system-eyebrow">FORM #{String(rank.tier_order).padStart(2, '0')}</div>
                    <strong>{rank.name}</strong>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>{rank.title}</div>
                  </div>
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', marginTop: '8px' }}>
                  Claimed {new Date(claimedAt).toLocaleDateString()}
                </div>
                <button type="button" className="sys-btn" style={{ width: '100%', marginTop: '10px' }} disabled={equipped} onClick={() => equipBadge(code)}>
                  <ShieldCheck size={15} /> {equipped ? 'Equipped as Profile Badge' : 'Use as Profile Badge'}
                </button>
              </HoloPanel>
            );
          })}
        </div>
      )}

      <section aria-labelledby="achievement-gallery-heading" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <HoloPanel variant="glow">
          <div className="system-eyebrow">Tracked App Activity</div>
          <h2 id="achievement-gallery-heading" className="system-title" style={{ margin: '4px 0 0', display: 'flex', alignItems: 'center', gap: 9, fontSize: '1.2rem' }}><Award size={20} color="#e9b84d" /> Achievement Gallery</h2>
          <p style={{ margin: '7px 0 0', color: 'var(--text-secondary)', fontSize: '.84rem' }}>Canon-inspired records earned from quests, habits, streaks, focus sessions, goals, campaigns, incursions, progression, realms, and collections. Locked achievements stay hidden.</p>
        </HoloPanel>
        {unlockedAchievements.length === 0 ? (
          <HoloPanel><strong>No achievements unlocked yet</strong><div style={{ color: 'var(--text-secondary)', fontSize: '.8rem', marginTop: 4 }}>Complete tracked activities to reveal your first achievement card.</div></HoloPanel>
        ) : (
          <HoloPanel className="achievement-gallery-container" style={{ padding: 12 }}>
            <div className="achievement-gallery-grid">
              {unlockedAchievements.map((achievement) => (
                <RaritySkin key={achievement.id} rarity={achievement.rarity} effect={achievement.rarity === 'legendary' ? 'lightning' : achievement.rarity === 'epic' ? 'fire' : 'spirit'} className="achievement-gallery-card" role="button" tabIndex={0} onClick={() => setSelectedAchievement(achievement)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedAchievement(achievement); }}>
                  <div className="achievement-gallery-card__icon"><Award size={21} color={ITEM_RARITY_COLORS[achievement.rarity] || '#d7b45b'} /></div>
                  <div className="achievement-gallery-card__body">
                    <strong>{achievement.name}</strong>
                    <RarityBar rarity={achievement.rarity} compact />
                  </div>
                  <span className={`achievement-gallery-card__status ${achievement.claimed_at ? 'is-claimed' : ''}`}>{achievement.claimed_at ? 'CLAIMED' : 'CLAIM'}</span>
                </RaritySkin>
              ))}
            </div>
          </HoloPanel>
        )}
      </section>
      <AchievementReveal achievement={selectedAchievement} onClose={() => setSelectedAchievement(null)} onClaim={selectedAchievement && !selectedAchievement.claimed_at ? () => claimAchievement(selectedAchievement) : undefined} />

      <section aria-labelledby="boss-collection-heading" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <HoloPanel variant="glow">
          <div className="system-eyebrow">Hollow Incursions</div>
          <h2 id="boss-collection-heading" className="system-title" style={{ margin: '4px 0 0', display: 'flex', alignItems: 'center', gap: '9px', fontSize: '1.2rem' }}>
            <Swords size={20} color="var(--danger)" /> Boss Gallery
          </h2>
          <p style={{ margin: '7px 0 0', color: 'var(--text-secondary)', fontSize: '.84rem' }}>
            Defeat a boss in Hollow Incursions to add its portrait to your gallery.
          </p>
        </HoloPanel>
        {defeatedBosses.length === 0 ? (
          <HoloPanel>
            <div style={{ padding: '6px 2px' }}>
              <strong>No boss portraits unlocked yet</strong>
              <div style={{ color: 'var(--text-secondary)', fontSize: '.8rem', marginTop: '3px' }}>Clear an instance, then defeat its linked boss to collect its icon.</div>
            </div>
          </HoloPanel>
        ) : (
          <div className="grid-3 progression-gallery-grid">
            {defeatedBosses.map((boss) => {
              const rarity = characterRarity(boss);
              return (
                <HoloPanel key={boss.id} style={{ padding: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <BossIcon name={boss.name} size={64} src={bossIconPath(boss.code)} />
                  <div style={{ minWidth: 0 }}>
                    <div className="system-eyebrow">VANQUISHED</div>
                    <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{boss.name}</strong>
                    <div style={{ color: rarity.color, fontSize: '.76rem', fontWeight: 700 }}>{rarity.label}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '.76rem' }}>{boss.title}</div>
                  </div>
                </HoloPanel>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="zanpakuto-collection-heading" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <HoloPanel variant="shadow" className="zan-gallery-hero">
          <div className="system-eyebrow">Shikai · Bankai · True releases</div>
          <h2 id="zanpakuto-collection-heading" className="system-title" style={{ margin: '5px 0 0', fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: 9 }}><Swords size={22} color="#E10600" /> Zanpakuto Gallery</h2>
          <p style={{ color: 'var(--text-secondary)', margin: '7px 0 0', maxWidth: 780 }}>Your acquired Zanpakuto collection. Select a card for details; unrevealed anime abilities are identified instead of invented.</p>
          <div className="zan-gallery-progress">
            <div><strong>{collectedCount}</strong><span>Collected</span></div>
            <div className="zan-gallery-progress__bar"><i style={{ width: `${gallery.zanpakutos.length ? (collectedCount / gallery.zanpakutos.length) * 100 : 0}%` }} /></div>
            <div><strong>{gallery.zanpakutos.length}</strong><span>Catalogued forms</span></div>
          </div>
        </HoloPanel>
        <HoloPanel>
          <div className="zan-gallery-tools">
            <label className="zan-gallery-search"><Search size={16} /><input aria-label="Search Zanpakuto" value={bladeSearch} onChange={(event) => setBladeSearch(event.target.value)} placeholder="Search blade or wielder..." /></label>
            <div className="zan-shop-filters">{[['all','All forms'],['sealed','Sealed'],['shikai','Shikai'],['bankai','Bankai']].map(([code,label]) => <button key={code} type="button" className={`sys-btn ${releaseFilter === code ? 'sys-btn--primary' : 'sys-btn--ghost'}`} style={{ padding: '6px 10px', fontSize: '.7rem' }} onClick={() => setReleaseFilter(code)}>{label}</button>)}</div>
          </div>
          {gallery.zanpakutos.length === 0 ? <div className="zan-gallery-empty">Zanpakuto catalog will appear after the store migration is applied.</div> : <div className="zan-item-grid">
            {filteredBlades.map((blade) => <RaritySkin key={blade.id} rarity={blade.rarity} effect={blade.catalog_metadata?.effect} className={`zan-item-card ${!blade.rank_unlocked ? 'zan-item-card--locked' : ''}`} role="button" tabIndex={0} onClick={() => setSelectedBlade(blade)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelectedBlade(blade); }}>
              <div className="zan-item-card__top"><span className="zan-item-card__seal">斬</span><span className="sys-badge" style={{ color: ITEM_RARITY_COLORS[blade.rarity] || '#aaa' }}>{blade.catalog_metadata?.release_form || 'Zanpakuto'}</span></div>
              <button type="button" className="zan-item-card__name" onClick={() => setSelectedBlade(blade)} style={{ border: 0, padding: 0, background: 'none', color: 'inherit', textAlign: 'left', cursor: 'pointer' }}>{blade.name}</button>
              <div className="zan-item-card__wielder">{blade.catalog_metadata?.wielder}</div>
              <div className="zan-item-card__desc">{blade.description}</div>
              <div className="zan-item-card__footer"><RarityBar rarity={blade.rarity} compact /><span className="zan-item-card__cost">{blade.owned ? 'COLLECTED' : blade.acquisition_mode === 'progression_reward' ? 'REWARD' : `${Number(blade.gold_cost).toLocaleString()} G`}</span></div>
              {!blade.owned && blade.acquisition_mode === 'coins' && <div style={{ color: blade.rank_unlocked ? '#715313' : '#777', fontSize: '.68rem', fontWeight: 750, textTransform: 'uppercase' }}>{blade.rank_unlocked ? 'Open detail to acquire' : <><LockKeyhole size={13} /> Rank {blade.required_rank_order} sealed</>}</div>}
              {blade.owned && <span className="sys-badge sys-badge--success" style={{ alignSelf: 'flex-start' }}>COLLECTED</span>}
            </RaritySkin>)}
          </div>}
          <div className="zan-unrevealed-note"><strong>Bankai not revealed in the anime:</strong> Aizen, Ukitake, Yoruichi, and other unrevealed forms are not assigned invented names or abilities.</div>
        </HoloPanel>
      </section>
      <ZanpakutoDetail item={selectedBlade} onClose={() => setSelectedBlade(null)} onAcquire={acquireBlade} currentRankOrder={hunterData?.hunter?.rank_order || 1} />
      <ZanpakutoReveal item={revealedItem} onClose={() => setRevealedItem(null)} />
    </div>
  );
}
