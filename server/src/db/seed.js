import path from 'path';
import { fileURLToPath } from 'url';
import { pool, withTransaction } from '../config/database.js';
import { DEFAULT_RANKS } from '../config/progression.js';
import { BLEACH_INCURSION_PATHS, INCURSION_INSTANCE_TYPES } from '../config/bleachIncursionPaths.js';
import { APP_ACTIVITY_ACHIEVEMENTS } from '../config/achievementCatalog.js';
import { getAchievementRewards } from '../config/achievementRewards.js';

const EQUIPMENT_SLOTS = [
  { code: 'main_weapon', name: 'Main Weapon', sortOrder: 1 },
  { code: 'secondary_weapon', name: 'Secondary Weapon', sortOrder: 2 },
  { code: 'helmet', name: 'Helmet', sortOrder: 3 },
  { code: 'chest_armor', name: 'Chest Armor', sortOrder: 4 },
  { code: 'gloves', name: 'Gloves', sortOrder: 5 },
  { code: 'boots', name: 'Boots', sortOrder: 6 },
  { code: 'accessories', name: 'Accessories', sortOrder: 7 },
  { code: 'aura', name: 'Aura', sortOrder: 8 },
  { code: 'outfit', name: 'Outfit', sortOrder: 9 },
];

const INVENTORY_CATALOG = [
  {
    code: 'steel_practice_dagger',
    name: 'Sealed Zanpakuto',
    description: 'A Soul Reaper\'s first Asauchi, ready to awaken its true name.',
    slotCode: 'main_weapon',
    rarity: 'common',
    setName: 'Asauchi Set',
    statBonuses: { agility: 1, strength: 1 },
    visualConfig: { color: '#8F8F8F', glow: '#E10600', style: 'dagger' },
    unlockCondition: 'Initial Soul Reaper training',
    goldCost: 50,
    isCraftable: false,
  },
  {
    code: 'kasaka_venom_fang',
    name: 'Shikai Edge',
    description: 'A released Zanpakuto edge that sharpens execution and resolve.',
    slotCode: 'main_weapon',
    rarity: 'rare',
    setName: 'First Release',
    statBonuses: { agility: 4, strength: 3, focus: 2 },
    visualConfig: { color: '#E10600', glow: '#B80D0D', style: 'curved_fang' },
    unlockCondition: 'Purify a major Hollow or 250 Gold',
    goldCost: 250,
    isCraftable: true,
  },
  {
    code: 'knight_killer',
    name: 'Hollow Bane Blade',
    description: 'A focused blade forged to cut through the strongest obstacles.',
    slotCode: 'secondary_weapon',
    rarity: 'epic',
    setName: 'Soul Reaper Arsenal',
    statBonuses: { strength: 5, discipline: 4, agility: 3 },
    visualConfig: { color: '#B80D0D', glow: '#1A1A1A', style: 'heavy_dagger' },
    unlockCondition: 'Reach Inner Hollow Awakening or craft with 600 Gold',
    goldCost: 600,
    isCraftable: true,
  },
  {
    code: 'demon_king_daggers',
    name: 'Twin Zanpakuto',
    description: 'A paired release built for swift, precise action.',
    slotCode: 'main_weapon',
    rarity: 'legendary',
    setName: 'Gotei Relics',
    statBonuses: { agility: 9, intelligence: 6, focus: 7 },
    visualConfig: { color: '#E10600', glow: '#1A1A1A', style: 'twin_storm' },
    unlockCondition: 'Defeat a Soul Society rival or 1,800 Gold',
    goldCost: 1800,
    isCraftable: true,
  },
  {
    code: 'kamish_wrath',
    name: 'True Tensa Zangetsu',
    description: 'A transcendent Zanpakuto forged through complete self-knowledge.',
    slotCode: 'main_weapon',
    rarity: 'mythic',
    setName: 'True Bankai',
    statBonuses: { strength: 14, agility: 12, discipline: 10 },
    visualConfig: { color: '#111111', glow: '#B80D0D', style: 'mythic_blade' },
    unlockCondition: 'Reach Dangai / Mugetsu or 4,500 Gold',
    goldCost: 4500,
    isCraftable: false,
  },
  {
    code: 'initiate_coat',
    name: 'Soul Reaper Shihakusho',
    description: 'The traditional uniform worn by a Soul Reaper in training.',
    slotCode: 'outfit',
    rarity: 'common',
    setName: 'Asauchi Set',
    statBonuses: { vitality: 1, discipline: 1 },
    visualConfig: { primary: '#13182B', accent: '#E10600' },
    unlockCondition: 'Initial Soul Reaper training',
    goldCost: 40,
    isCraftable: false,
  },
  {
    code: 'vanguard_chestplate',
    name: 'Captain\'s Haori',
    description: 'A captain\'s mantle, earned through steady discipline under pressure.',
    slotCode: 'chest_armor',
    rarity: 'rare',
    setName: 'Captain\'s Attire',
    statBonuses: { vitality: 5, discipline: 4 },
    visualConfig: { primary: '#182442', accent: '#E10600' },
    unlockCondition: '350 Gold or seated officer milestone',
    goldCost: 350,
    isCraftable: true,
  },
  {
    code: 'red_knight_helm',
    name: 'Hollow Mask',
    description: 'A mask that channels the will to face inner Hollow power.',
    slotCode: 'helmet',
    rarity: 'epic',
    setName: 'Visored Trial',
    statBonuses: { focus: 6, wisdom: 5, strength: 3 },
    visualConfig: { primary: '#2D142C', accent: '#E10600' },
    unlockCondition: 'Defeat Sosuke Aizen',
    goldCost: 900,
    isCraftable: false,
  },
  {
    code: 'precision_gauntlets',
    name: 'Shunpo Bracers',
    description: 'Bracers for focused movement and deliberate practice.',
    slotCode: 'gloves',
    rarity: 'rare',
    setName: 'Awakening Set',
    statBonuses: { creativity: 3, agility: 2 },
    visualConfig: { primary: '#13182B', accent: '#686868' },
    unlockCondition: '180 Gold',
    goldCost: 180,
    isCraftable: true,
  },
  {
    code: 'phantom_striders',
    name: 'Shunpo Sandals',
    description: 'Light sandals for swift movement and consistent daily momentum.',
    slotCode: 'boots',
    rarity: 'rare',
    setName: 'Soul Reaper Uniform',
    statBonuses: { agility: 5, vitality: 3 },
    visualConfig: { primary: '#0D1020', accent: '#111111' },
    unlockCondition: '420 Gold',
    goldCost: 420,
    isCraftable: true,
  },
  {
    code: 'system_signet',
    name: 'Soul Reaper Badge',
    description: 'A badge representing service, knowledge, and responsibility.',
    slotCode: 'accessories',
    rarity: 'epic',
    setName: 'Soul Society Relics',
    statBonuses: { intelligence: 6, wisdom: 6, creativity: 4 },
    visualConfig: { primary: '#1A1A1A', accent: '#E10600' },
    unlockCondition: '950 Gold',
    goldCost: 950,
    isCraftable: true,
  },
  {
    code: 'holographic_pulse_aura',
    name: 'Reiatsu Aura',
    description: 'A crimson spiritual pressure field surrounding a focused Soul Reaper.',
    slotCode: 'aura',
    rarity: 'rare',
    setName: 'Spiritual Pressure',
    statBonuses: { focus: 4, discipline: 4 },
    visualConfig: { color: '#E10600', intensity: 0.7 },
    unlockCondition: 'Reach Inner Hollow Awakening or 500 Gold',
    goldCost: 500,
    isCraftable: false,
  },
  {
    code: 'shadow_monarch_mantle',
    name: 'Royal Guard Robes',
    description: 'Ceremonial robes for a Soul Reaper who has mastered their inner power.',
    slotCode: 'aura',
    rarity: 'almighty',
    setName: 'Squad Zero',
    statBonuses: { strength: 10, intelligence: 10, discipline: 10, focus: 10 },
    visualConfig: { color: '#111111', intensity: 1.0 },
    unlockCondition: 'Reach Soul King Candidate or 8,000 Gold',
    goldCost: 8000,
    isCraftable: false,
  },
];

const SHADOW_SOLDIERS = [
  {
    code: 'igris',
    name: 'Kensei Muguruma',
    title: 'Visored Captain',
    rarity: 'epic',
    description: 'A disciplined captain whose resolve is forged through consistent training.',
    specialAbility: 'Hollowfied Resolve: Represents focus and discipline during deep work.',
    unlockCondition: 'Defeat Sosuke Aizen or achieve a 30-day streak.',
    visualConfig: { primary: '#1E1133', accent: '#FF4E6A', plume: true },
    powerRating: 240,
  },
  {
    code: 'tank',
    name: 'Kenpachi Zaraki',
    title: 'Eleventh Division Captain',
    rarity: 'rare',
    description: 'A fearless fighter whose strength is built through relentless physical training.',
    specialAbility: 'Unbound Combat: Represents stamina through demanding weeks.',
    unlockCondition: 'Complete the endurance Hollow trial.',
    visualConfig: { primary: '#13263E', accent: '#E10600', scale: 1.25 },
    powerRating: 180,
  },
  {
    code: 'iron',
    name: 'Renji Abarai',
    title: 'Sixth Division Lieutenant',
    rarity: 'rare',
    description: 'A steadfast lieutenant who keeps moving forward through every setback.',
    specialAbility: 'Zabimaru Resolve: Represents consistency and self-control.',
    unlockCondition: 'Complete the 30-Day Soul Reaper training trial.',
    visualConfig: { primary: '#1A1F35', accent: '#686868', shield: true },
    powerRating: 190,
  },
  {
    code: 'tusk',
    name: 'Kisuke Urahara',
    title: 'Former Captain and Inventor',
    rarity: 'legendary',
    description: 'A brilliant strategist who turns careful study into practical invention.',
    specialAbility: 'Benihime Insight: Represents learning, planning, and creative craft.',
    unlockCondition: 'Complete 2 major learning campaigns or defeat a Hollow strategist.',
    visualConfig: { primary: '#2B143D', accent: '#1A1A1A', orb: true },
    powerRating: 320,
  },
  {
    code: 'beru',
    name: 'Rukia Kuchiki',
    title: 'Thirteenth Division Captain',
    rarity: 'mythical',
    description: 'A composed Soul Reaper whose resolve grows stronger through adversity.',
    specialAbility: 'Sode no Shirayuki: Represents precision and calm execution.',
    unlockCondition: 'Defeat the Hueco Mundo Hollow or reach Dangai / Mugetsu.',
    visualConfig: { primary: '#0D0B1A', accent: '#111111', wings: true },
    powerRating: 480,
  },
  {
    code: 'bellion',
    name: 'Byakuya Kuchiki',
    title: 'Sixth Division Captain',
    rarity: 'divine',
    description: 'A refined captain whose mastery comes from patience, precision, and duty.',
    specialAbility: 'Senbonzakura: Represents complete mastery of personal discipline.',
    unlockCondition: 'Reach Soul King Candidate rank.',
    visualConfig: { primary: '#070512', accent: '#660000', wings: true, crown: true },
    powerRating: 750,
  },
];

const ACHIEVEMENTS = [
  {
    code: 'first_awakening',
    name: 'First Release',
    description: 'Begin Soul Reaper training and complete your first duty.',
    rarity: 'common',
    titleReward: 'Asauchi Initiate',
    xpReward: 100,
    currencyReward: 75,
    icon: 'Sparkles',
    criteria: { questsCompleted: 1 },
  },
  {
    code: 'iron_will_7',
    name: 'Seven-Day Iron Will',
    description: 'Maintain a Soul Reaper training streak for 7 consecutive days.',
    rarity: 'rare',
    titleReward: 'Relentless Initiate',
    xpReward: 250,
    currencyReward: 150,
    icon: 'Flame',
    criteria: { streakDays: 7 },
  },
  {
    code: 'deep_focus_10',
    name: 'Architect of Focus',
    description: 'Complete 10 quests with verified timer sessions.',
    rarity: 'rare',
    titleReward: 'Deep Work Specialist',
    xpReward: 300,
    currencyReward: 200,
    icon: 'Crosshair',
    criteria: { questsCompleted: 10 },
  },
  {
    code: 'first_boss_slayer',
    name: 'Instance Conqueror',
    description: 'Purify your first major Hollow in an encounter.',
    rarity: 'epic',
    titleReward: 'Boss Slayer',
    xpReward: 600,
    currencyReward: 400,
    icon: 'Swords',
    criteria: { bossesDefeated: 1 },
  },
  {
    code: 'rank_c_ascension',
    name: 'Hollow Within',
    description: 'Reach Inner Hollow Awakening and confront the power within.',
    rarity: 'epic',
    titleReward: 'Hollow Within',
    xpReward: 500,
    currencyReward: 350,
    icon: 'Shield',
    criteria: { minRankOrder: 3 },
  },
  {
    code: 'rank_s_apex',
    name: 'Mugetsu Unleashed',
    description: 'Reach Dangai / Mugetsu during the Fake Karakura saga.',
    rarity: 'legendary',
    titleReward: 'Mugetsu Adept',
    xpReward: 2000,
    currencyReward: 1500,
    icon: 'Crown',
    criteria: { minRankOrder: 6 },
  },
  {
    code: 'shadow_commander',
    name: 'Gotei 13 Seat',
    description: 'Recruit at least 3 Soul Reapers to your division.',
    rarity: 'legendary',
    titleReward: 'Division Commander',
    xpReward: 1200,
    currencyReward: 800,
    icon: 'Ghost',
    criteria: { shadowCount: 3 },
  },
];

const REWARD_PROFILES = [
  { difficulty: 'normal', durationDays: 30, xpReward: 800, currencyReward: 400, bossXp: 1000, bossGold: 500, item: 'kasaka_venom_fang', soldier: 'iron' },
  { difficulty: 'epic', durationDays: 90, xpReward: 2000, currencyReward: 1000, bossXp: 1800, bossGold: 900, item: 'red_knight_helm', soldier: 'igris' },
  { difficulty: 'hard', durationDays: 45, xpReward: 1100, currencyReward: 550, bossXp: 1200, bossGold: 600, item: 'vanguard_chestplate', soldier: 'tank' },
  { difficulty: 'legendary', durationDays: 60, xpReward: 1400, currencyReward: 700, bossXp: 2200, bossGold: 1100, item: 'demon_king_daggers', soldier: 'tusk' },
];
const PATH_THEMES = ['frozen_dungeon', 'ancient_ruins', 'dark_castle', 'shadow_forest', 'underground_chamber', 'mystical_dimension'];
const TEMPLATE_DUNGEONS = BLEACH_INCURSION_PATHS.flatMap((storyPath) => INCURSION_INSTANCE_TYPES.map((instance, instanceIndex) => {
  const reward = REWARD_PROFILES[instanceIndex];
  const code = `bleach_path_${String(storyPath.number).padStart(2, '0')}_instance_${instanceIndex + 1}`;
  return {
    code,
    name: `${storyPath.title.split(/\u2014/)[0].trim()}: ${instance.title}`,
    description: `${storyPath.description} ${instance.objective}`,
    theme: PATH_THEMES[(storyPath.number - 1) % PATH_THEMES.length],
    difficulty: reward.difficulty,
    requiredRankOrder: Math.min(4, Math.ceil(storyPath.number / 5)),
    durationDays: reward.durationDays,
    xpReward: reward.xpReward,
    currencyReward: reward.currencyReward,
    storyPath,
    instanceOrder: instanceIndex + 1,
    stages: [
      { title: 'Prepare', criteria: 'Choose one small, specific real-life action that starts this operation.', targetCount: 1 },
      { title: 'Make Progress', criteria: 'Complete a focused work, learning, health, or personal-responsibility session.', targetCount: 1 },
      { title: 'Finish the Objective', criteria: 'Complete the real-life task you set for this operation and record the result.', targetCount: 1 },
    ],
    boss: {
      code: `${code}_boss`,
      name: storyPath.bosses[instanceIndex],
      title: `${instance.title} Adversary`,
      description: `The final real-life milestone guarding ${storyPath.title}.`,
      difficulty: reward.difficulty,
      criteria: 'Complete the instance objectives and describe the real-life milestone you accomplished.',
      xpReward: reward.bossXp,
      currencyReward: reward.bossGold,
      rewardItemCode: reward.item,
      rewardSoldierCode: reward.soldier,
    },
  };
}));

export async function runSeeds() {
  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('shadow-system-catalog-seed'))");
    console.log('[SEED] Upserting ranks and avatar evolutions...');
    for (const rank of DEFAULT_RANKS) {
      await client.query(
        `INSERT INTO hunter_ranks (
           code, name, title, tier_order, is_hidden, min_level,
           min_total_stats, min_milestones, min_bosses, min_streak,
           color_hex, aura_effect, evolution_stage, unlock_description
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name,
           title = EXCLUDED.title,
           tier_order = EXCLUDED.tier_order,
           is_hidden = EXCLUDED.is_hidden,
           min_level = EXCLUDED.min_level,
           min_total_stats = EXCLUDED.min_total_stats,
           min_milestones = EXCLUDED.min_milestones,
           min_bosses = EXCLUDED.min_bosses,
           min_streak = EXCLUDED.min_streak,
           color_hex = EXCLUDED.color_hex,
           aura_effect = EXCLUDED.aura_effect,
           evolution_stage = EXCLUDED.evolution_stage,
           unlock_description = EXCLUDED.unlock_description`,
        [
          rank.code,
          rank.name,
          rank.title,
          rank.tierOrder,
          rank.isHidden,
          rank.minLevel,
          rank.minTotalStats,
          rank.minMilestones,
          rank.minBosses,
          rank.minStreak,
          rank.colorHex,
          rank.auraEffect,
          rank.evolutionStage,
          `Unlocks ${rank.title} evolution form and ${rank.auraEffect.replace(/_/g, ' ')} aura.`,
        ]
      );

      await client.query(
        `INSERT INTO avatar_evolutions (stage_number, name, rank_code, description, visual_config)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (stage_number) DO UPDATE SET
           name = EXCLUDED.name,
           rank_code = EXCLUDED.rank_code,
           description = EXCLUDED.description,
           visual_config = EXCLUDED.visual_config`,
        [
          rank.evolutionStage,
          `Stage ${rank.evolutionStage}: ${rank.title}`,
          rank.code,
          `Hunter avatar evolution aligned with ${rank.name} (${rank.title}).`,
          JSON.stringify({
            auraColor: rank.colorHex,
            auraEffect: rank.auraEffect,
            armorTier: rank.evolutionStage,
            cloakEnabled: rank.evolutionStage >= 4,
            crownEnabled: rank.evolutionStage >= 10,
          }),
        ]
      );
    }

    // Keep earned progression titles selectable as active titles for existing
    // profiles after a progression title catalog update. Other earned titles stay.
    const legacyProgressionTitles = [
      'Agent of the Shinigami', 'Soul Society', 'Arrancar',
      'Fake Karakura', 'Lost Agent', 'TYBW',
    ];
    await client.query(
      `UPDATE hunter_profiles hp
       SET unlocked_titles = COALESCE((
             SELECT jsonb_agg(DISTINCT title_value)
             FROM (
               SELECT old_title.value AS title_value
               FROM jsonb_array_elements_text(hp.unlocked_titles) AS old_title(value)
               WHERE old_title.value <> ALL($1::text[])
               UNION ALL
               SELECT hr.title
               FROM hunter_ranks hr
               JOIN hunter_ranks current_rank ON current_rank.id = hp.current_rank_id
               WHERE hr.tier_order <= current_rank.tier_order
             ) titles
           ), '[]'::jsonb),
           active_title = CASE
             WHEN hp.active_title = ANY($1::text[]) THEN current_rank.title
             ELSE hp.active_title
           END
       FROM hunter_ranks current_rank
       WHERE current_rank.id = hp.current_rank_id`,
      [legacyProgressionTitles]
    );

    console.log('[SEED] Upserting equipment slots and starter catalog...');
    for (const slot of EQUIPMENT_SLOTS) {
      await client.query(
        `INSERT INTO equipment_slots (code, name, sort_order)
         VALUES ($1, $2, $3)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order`,
        [slot.code, slot.name, slot.sortOrder]
      );
    }

    for (const item of INVENTORY_CATALOG) {
      await client.query(
        `INSERT INTO inventory_items (
           code, name, description, slot_code, rarity, set_name,
           stat_bonuses, visual_config, unlock_condition, gold_cost, is_craftable
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           set_name = EXCLUDED.set_name,
           rarity = EXCLUDED.rarity,
           stat_bonuses = EXCLUDED.stat_bonuses,
           visual_config = EXCLUDED.visual_config,
           unlock_condition = EXCLUDED.unlock_condition,
           gold_cost = EXCLUDED.gold_cost`,
        [
          item.code,
          item.name,
          item.description,
          item.slotCode,
          item.rarity,
          item.setName,
          JSON.stringify(item.statBonuses),
          JSON.stringify(item.visualConfig),
          item.unlockCondition,
          item.goldCost,
          item.isCraftable,
        ]
      );
    }

    console.log('[SEED] Upserting shadow soldiers...');
    for (const soldier of SHADOW_SOLDIERS) {
      await client.query(
        `INSERT INTO shadow_soldiers (
           code, name, title, rarity, description, special_ability,
           unlock_condition, visual_config, power_rating
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name,
           title = EXCLUDED.title,
           rarity = EXCLUDED.rarity,
           description = EXCLUDED.description,
           special_ability = EXCLUDED.special_ability,
           unlock_condition = EXCLUDED.unlock_condition,
           visual_config = EXCLUDED.visual_config,
           power_rating = EXCLUDED.power_rating`,
        [
          soldier.code,
          soldier.name,
          soldier.title,
          soldier.rarity,
          soldier.description,
          soldier.specialAbility,
          soldier.unlockCondition,
          JSON.stringify(soldier.visualConfig),
          soldier.powerRating,
        ]
      );
    }

    console.log('[SEED] Upserting achievements...');
    const achievementSeeds = [...ACHIEVEMENTS, ...APP_ACTIVITY_ACHIEVEMENTS].map((ach) => {
      const rewards = getAchievementRewards(ach.rarity);
      return {
        code: ach.code,
        name: ach.name,
        description: ach.description,
        rarity: ach.rarity,
        title_reward: ach.titleReward,
        xp_reward: rewards.xpReward,
        currency_reward: rewards.currencyReward,
        icon: ach.icon,
        criteria: ach.criteria,
      };
    });
    await client.query(
      `INSERT INTO achievements (
         code,name,description,rarity,title_reward,xp_reward,currency_reward,icon,criteria
       )
       SELECT code,name,description,rarity,title_reward,xp_reward,currency_reward,icon,criteria
       FROM jsonb_to_recordset($1::jsonb) AS ach(
         code TEXT,name TEXT,description TEXT,rarity TEXT,title_reward TEXT,
         xp_reward INTEGER,currency_reward INTEGER,icon TEXT,criteria JSONB
       )
       ON CONFLICT (code) DO UPDATE SET
         name=EXCLUDED.name,description=EXCLUDED.description,rarity=EXCLUDED.rarity,
         icon=EXCLUDED.icon,title_reward=EXCLUDED.title_reward,xp_reward=EXCLUDED.xp_reward,
         currency_reward=EXCLUDED.currency_reward,criteria=EXCLUDED.criteria`,
      [JSON.stringify(achievementSeeds)]
    );

    console.log(`[SEED] Upserting ${TEMPLATE_DUNGEONS.length} dungeon templates in batches...`);
    const dungeonSeeds = TEMPLATE_DUNGEONS.map((d) => ({
      code: d.code,
      name: d.name,
      description: d.description,
      environment_theme: d.theme,
      difficulty: d.difficulty,
      required_rank_order: d.requiredRankOrder,
      duration_days: d.durationDays,
      xp_reward: d.xpReward,
      currency_reward: d.currencyReward,
      story_path_number: d.storyPath.number,
      story_path_title: d.storyPath.title,
      story_path_image: d.storyPath.image,
      instance_order: d.instanceOrder,
    }));
    const dungeonJson = JSON.stringify(dungeonSeeds);
    const dungeonSeedShape = `jsonb_to_recordset($1::jsonb) AS s(
      code text, name text, description text, environment_theme text, difficulty text,
      required_rank_order integer, duration_days integer, xp_reward integer, currency_reward integer,
      story_path_number integer, story_path_title text, story_path_image text, instance_order integer
    )`;
    await client.query(
      `WITH seeds AS (SELECT * FROM ${dungeonSeedShape})
       UPDATE dungeons d SET
         name=s.name, description=s.description, environment_theme=s.environment_theme,
         difficulty=s.difficulty, required_rank_order=s.required_rank_order,
         duration_days=s.duration_days, xp_reward=s.xp_reward, currency_reward=s.currency_reward,
         story_path_number=s.story_path_number, story_path_title=s.story_path_title,
         story_path_image=s.story_path_image, instance_order=s.instance_order, is_template=TRUE
       FROM seeds s WHERE d.user_id IS NULL AND d.code=s.code`,
      [dungeonJson]
    );
    await client.query(
      `WITH seeds AS (SELECT * FROM ${dungeonSeedShape})
       INSERT INTO dungeons (
         user_id, code, name, description, environment_theme, difficulty,
         required_rank_order, duration_days, xp_reward, currency_reward,
         story_path_number, story_path_title, story_path_image, instance_order, is_template
       )
       SELECT NULL,s.code,s.name,s.description,s.environment_theme,s.difficulty,
         s.required_rank_order,s.duration_days,s.xp_reward,s.currency_reward,
         s.story_path_number,s.story_path_title,s.story_path_image,s.instance_order,TRUE
       FROM seeds s
       WHERE NOT EXISTS (SELECT 1 FROM dungeons d WHERE d.user_id IS NULL AND d.code=s.code)`,
      [dungeonJson]
    );

    const stageSeeds = TEMPLATE_DUNGEONS.flatMap((d) => d.stages.map((stage, index) => ({
      dungeon_code: d.code,
      stage_number: index + 1,
      title: stage.title,
      completion_criteria: stage.criteria,
      target_count: stage.targetCount,
    })));
    await client.query(
      `WITH seeds AS (
         SELECT * FROM jsonb_to_recordset($1::jsonb) AS s(
           dungeon_code text, stage_number integer, title text, completion_criteria text, target_count integer
         )
       ), dungeon_refs AS (
         SELECT DISTINCT ON (code) id, code FROM dungeons WHERE user_id IS NULL ORDER BY code, created_at, id
       )
       INSERT INTO dungeon_stages (dungeon_id, stage_number, title, completion_criteria, target_count)
       SELECT d.id,s.stage_number,s.title,s.completion_criteria,s.target_count
       FROM seeds s JOIN dungeon_refs d ON d.code=s.dungeon_code
       ON CONFLICT (dungeon_id, stage_number) DO UPDATE SET
         title=EXCLUDED.title, completion_criteria=EXCLUDED.completion_criteria, target_count=EXCLUDED.target_count`,
      [JSON.stringify(stageSeeds)]
    );

    const bossSeeds = TEMPLATE_DUNGEONS.map((d) => ({
      dungeon_code: d.code,
      code: d.boss.code,
      name: d.boss.name,
      title: d.boss.title,
      description: d.boss.description,
      environment_theme: d.theme,
      difficulty: d.boss.difficulty,
      real_world_criteria: d.boss.criteria,
      xp_reward: d.boss.xpReward,
      currency_reward: d.boss.currencyReward,
      reward_item_code: d.boss.rewardItemCode,
      reward_soldier_code: d.boss.rewardSoldierCode,
    }));
    const bossSeedShape = `jsonb_to_recordset($1::jsonb) AS s(
      dungeon_code text, code text, name text, title text, description text,
      environment_theme text, difficulty text, real_world_criteria text,
      xp_reward integer, currency_reward integer, reward_item_code text, reward_soldier_code text
    )`;
    await client.query(
      `WITH seeds AS (SELECT * FROM ${bossSeedShape}), dungeon_refs AS (
         SELECT DISTINCT ON (code) id, code FROM dungeons WHERE user_id IS NULL ORDER BY code, created_at, id
       )
       UPDATE boss_encounters b SET
         dungeon_id=d.id, name=s.name, title=s.title, description=s.description,
         environment_theme=s.environment_theme, difficulty=s.difficulty,
         real_world_criteria=s.real_world_criteria, xp_reward=s.xp_reward,
         currency_reward=s.currency_reward, reward_item_code=s.reward_item_code,
         reward_soldier_code=s.reward_soldier_code
       FROM seeds s JOIN dungeon_refs d ON d.code=s.dungeon_code
       WHERE b.user_id IS NULL AND b.code=s.code`,
      [JSON.stringify(bossSeeds)]
    );
    await client.query(
      `WITH seeds AS (SELECT * FROM ${bossSeedShape}), dungeon_refs AS (
         SELECT DISTINCT ON (code) id, code FROM dungeons WHERE user_id IS NULL ORDER BY code, created_at, id
       )
       INSERT INTO boss_encounters (
         user_id,dungeon_id,code,name,title,description,environment_theme,difficulty,
         max_hp,current_hp,real_world_criteria,xp_reward,currency_reward,reward_item_code,reward_soldier_code,status
       )
       SELECT NULL,d.id,s.code,s.name,s.title,s.description,s.environment_theme,s.difficulty,
         100,100,s.real_world_criteria,s.xp_reward,s.currency_reward,s.reward_item_code,s.reward_soldier_code,'active'
       FROM seeds s JOIN dungeon_refs d ON d.code=s.dungeon_code
       WHERE NOT EXISTS (SELECT 1 FROM boss_encounters b WHERE b.user_id IS NULL AND b.code=s.code)`,
      [JSON.stringify(bossSeeds)]
    );
    console.log(`[SEED] Dungeon catalog ready (${stageSeeds.length} stages, ${bossSeeds.length} bosses).`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSeeds()
    .then(() => {
      console.log('[SEED] Soul Society catalogs seeded successfully.');
      return pool.end();
    })
    .catch((err) => {
      console.error('[SEED] Failed:', err);
      process.exit(1);
    });
}
