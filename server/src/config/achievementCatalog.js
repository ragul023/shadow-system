import { getAchievementRewards } from './achievementRewards.js';

const milestoneTargets = [1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 75, 100, 150, 250];

const tracks = [
  { metric: 'quests_completed', label: 'quests completed', short: 'Questbreaker', icon: 'ScrollText' },
  { metric: 'daily_main_completed', label: 'Daily Main quests completed', short: 'Main Duty', icon: 'Flame' },
  { metric: 'daily_secondary_completed', label: 'Daily Secondary quests completed', short: 'Second Blade', icon: 'Swords' },
  { metric: 'side_quests_completed', label: 'Side Quests completed', short: 'Side Mission', icon: 'Compass' },
  { metric: 'timed_quests_completed', label: 'deadline-bound quests completed', short: 'Against the Clock', icon: 'Timer', targets: milestoneTargets.slice(0, 14) },
  { metric: 'habit_checkins', label: 'habit check-ins recorded', short: 'Daily Resolve', icon: 'Heart' },
  { metric: 'habit_streak', label: 'consecutive days in a habit streak', short: 'Unbroken Spirit', icon: 'Flame' },
  { metric: 'focus_sessions', label: 'focus sessions completed', short: 'Focused Reiatsu', icon: 'Target', targets: milestoneTargets.slice(0, 14) },
  { metric: 'focus_minutes', label: 'focused minutes recorded', short: 'Still Mind', icon: 'Timer' },
  { metric: 'goals_completed', label: 'long-term goals completed', short: 'Distant Horizon', icon: 'Flag' },
  { metric: 'milestones_completed', label: 'goal milestones completed', short: 'Milestone Keeper', icon: 'CheckCircle2' },
  { metric: 'campaign_missions_completed', label: 'campaign missions completed', short: 'Story in Motion', icon: 'BookOpen' },
  { metric: 'campaign_chapters_completed', label: 'campaign chapters completed', short: 'Chapter Closer', icon: 'BookOpen', targets: milestoneTargets.slice(0, 14) },
  { metric: 'campaigns_completed', label: 'campaigns completed', short: 'Saga Finisher', icon: 'Trophy' },
  { metric: 'incursions_completed', label: 'Hollow Incursions cleared', short: 'Gatebreaker', icon: 'DoorOpen' },
  { metric: 'bosses_defeated', label: 'bosses defeated', short: 'Hollow Slayer', icon: 'Swords' },
  { metric: 'rank_order', label: 'progression forms reached', short: 'Release Master', icon: 'Crown', targets: Array.from({ length: 13 }, (_, i) => i + 1) },
  { metric: 'realm_quests_completed', label: 'realm-assigned quests completed', short: 'Realm Guardian', icon: 'Globe', targets: milestoneTargets.slice(0, 14) },
  { metric: 'zanpakutos_owned', label: 'Zanpakuto collected', short: 'Blade Collector', icon: 'Sword', targets: milestoneTargets.slice(0, 14) },
  { metric: 'store_items_owned', label: 'store items collected', short: 'Relic Keeper', icon: 'Package', targets: milestoneTargets.slice(0, 14) },
  { metric: 'gold_earned', label: 'Gold earned through app activity', short: 'Treasury Builder', icon: 'Coins', targets: [100, 250, 500, 1000, 2500, 5000, 10000, 20000, 35000, 50000, 75000, 100000, 150000, 250000] },
];

const animeReferences = [
  ['Ichigo Kurosaki', 'Substitute Soul Reaper'], ['Rukia Kuchiki', 'Soul Society'],
  ['Renji Abarai', 'Soul Society'], ['Byakuya Kuchiki', 'Soul Society'],
  ['Yoruichi Shihoin', 'Soul Society'], ['Kisuke Urahara', 'Arrancar'],
  ['Orihime Inoue', 'Hueco Mundo'], ['Uryu Ishida', 'Hueco Mundo'],
  ['Yasutora Sado', 'Hueco Mundo'], ['Grimmjow Jaegerjaquez', 'Arrancar'],
  ['Ulquiorra Cifer', 'Hueco Mundo'], ['Sosuke Aizen', 'Fake Karakura Town'],
  ['Shinji Hirako', 'Visored'], ['Toshiro Hitsugaya', 'Fake Karakura Town'],
  ['Kenpachi Zaraki', 'Soul Society'], ['Retsu Unohana', 'Thousand-Year Blood War'],
  ['Shunsui Kyoraku', 'Thousand-Year Blood War'], ['Genryusai Yamamoto', 'Thousand-Year Blood War'],
  ['Yhwach', 'Thousand-Year Blood War'], ['Ichibe Hyosube', 'Royal Palace'],
];

const rarityByTier = ['common', 'common', 'rare', 'rare', 'mythic', 'mythic', 'epic', 'epic', 'legendary', 'legendary', 'marvelous', 'mystic-marvelous', 'god-like', 'almighty', 'life-top'];
const titleByTier = ['First Step', 'Steady Resolve', 'Seated Officer', 'Shikai Awakening', 'Lieutenant’s Oath', 'Captain’s Resolve', 'Bankai Resonance', 'Hollow’s Challenge', 'Visored Spirit', 'Espada’s Trial', 'Royal Guard Ascent', 'Soul King’s Shadow', 'Beyond the Limits', 'Heaven-Splitting Resolve', 'Life-Top Transcendence'];

export const APP_ACTIVITY_ACHIEVEMENTS = tracks.flatMap((track, trackIndex) => {
  const targets = track.targets || milestoneTargets;
  return targets.map((threshold, tierIndex) => {
    const [character, arc] = animeReferences[(trackIndex * 3 + tierIndex) % animeReferences.length];
    const number = String(tierIndex + 1).padStart(2, '0');
    return {
      code: `app_${track.metric}_${String(threshold).padStart(5, '0')}`,
      name: `${character}’s ${titleByTier[tierIndex]} · ${track.short}`,
      description: `Inspired by ${character} and the ${arc} story. ${threshold} ${track.label} earns this record of your real-life progress.`,
      rarity: rarityByTier[tierIndex],
      titleReward: null,
      ...getAchievementRewards(rarityByTier[tierIndex]),
      icon: track.icon,
      criteria: { metric: track.metric, threshold, activity: track.short, tier: Number(number) },
    };
  });
});

