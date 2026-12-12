import path from 'path';
import { fileURLToPath } from 'url';
import { pool, withTransaction } from '../config/database.js';
import { DEFAULT_RANKS } from '../config/progression.js';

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
    unlockCondition: 'Achieve Shikai or craft with 600 Gold',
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
    rarity: 'mythical',
    setName: 'True Bankai',
    statBonuses: { strength: 14, agility: 12, discipline: 10 },
    visualConfig: { color: '#111111', glow: '#B80D0D', style: 'mythic_blade' },
    unlockCondition: 'Reach Visored Captain or 4,500 Gold',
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
    rarity: 'uncommon',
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
    unlockCondition: 'Achieve Shikai or 500 Gold',
    goldCost: 500,
    isCraftable: false,
  },
  {
    code: 'shadow_monarch_mantle',
    name: 'Royal Guard Robes',
    description: 'Ceremonial robes for a Soul Reaper who has mastered their inner power.',
    slotCode: 'aura',
    rarity: 'divine',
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
    unlockCondition: 'Defeat the Hueco Mundo Hollow or reach Visored Captain.',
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
    name: 'Beyond Ordinary',
    description: 'Achieve Shikai and learn your Zanpakuto\'s first release.',
    rarity: 'epic',
    titleReward: 'Shikai Adept',
    xpReward: 500,
    currencyReward: 350,
    icon: 'Shield',
    criteria: { minRankOrder: 3 },
  },
  {
    code: 'rank_s_apex',
    name: 'Tenth Seat of Power',
    description: 'Achieve Visored Captain standing.',
    rarity: 'legendary',
    titleReward: 'Visored Captain',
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

const TEMPLATE_DUNGEONS = [
  {
    code: 'consistency_gate_30',
    name: '30-Day Hollow Purification Trial',
    description: 'Build unbreakable daily habits through thirty days of Soul Reaper training.',
    theme: 'ancient_ruins',
    difficulty: 'normal',
    requiredRankOrder: 1,
    durationDays: 30,
    xpReward: 800,
    currencyReward: 400,
    stages: [
      { title: 'Week 1: Establish the Baseline', criteria: 'Complete 7 days of core daily quests without skipping two days in a row.', targetCount: 7 },
      { title: 'Week 2: Resist the Drift', criteria: 'Log 14 total consistency days and complete 3 focus sessions.', targetCount: 7 },
      { title: 'Weeks 3–4: Soul Reaper Resolve', criteria: 'Finish 30 cumulative disciplined days and purify the trial Hollow.', targetCount: 16 },
    ],
    boss: {
      code: 'boss_gate_sentinel',
      name: 'Grand Fisher',
      title: 'Hollow of the Lost',
      description: 'Test of sustained daily execution over 30 days.',
      difficulty: 'hard',
      criteria: 'Complete all 3 stages of the 30-Day Hollow Purification Trial.',
      xpReward: 1000,
      currencyReward: 500,
      rewardItemCode: 'kasaka_venom_fang',
      rewardSoldierCode: 'iron',
    },
  },
  {
    code: 'programming_citadel_90',
    name: '90-Day Gotei 13 Mastery Arc',
    description: 'Master fundamentals, data structures, and ship a production-grade portfolio project.',
    theme: 'dark_castle',
    difficulty: 'epic',
    requiredRankOrder: 2,
    durationDays: 90,
    xpReward: 2000,
    currencyReward: 1000,
    stages: [
      { title: 'Stage 1: Core Architecture & Algorithms', criteria: 'Solve 30 deliberate technical problems with written notes.', targetCount: 30 },
      { title: 'Stage 2: Systems & Backend Craft', criteria: 'Ship 2 full-stack modules with automated tests.', targetCount: 2 },
      { title: 'Stage 3: Citadel Capstone', criteria: 'Deploy and document a complete real-world application.', targetCount: 1 },
    ],
    boss: {
      code: 'boss_igris_citadel',
      name: 'Sosuke Aizen',
      title: 'Traitor of Soul Society',
      description: 'Represents completing a demanding engineering milestone or realistic mock interview.',
      difficulty: 'epic',
      criteria: 'Pass a realistic technical interview challenge or ship your flagship capstone.',
      xpReward: 1800,
      currencyReward: 900,
      rewardItemCode: 'red_knight_helm',
      rewardSoldierCode: 'igris',
    },
  },
  {
    code: 'frozen_vitality_cavern',
    name: 'White Hollow Endurance Trial',
    description: 'Build physical resilience, strength training consistency, and restorative sleep.',
    theme: 'frozen_dungeon',
    difficulty: 'hard',
    requiredRankOrder: 1,
    durationDays: 45,
    xpReward: 1100,
    currencyReward: 550,
    stages: [
      { title: 'Stage 1: Cold Awakening', criteria: 'Complete 12 structured workouts.', targetCount: 12 },
      { title: 'Stage 2: Recovery Discipline', criteria: 'Log 20 nights of 7+ hour recovery sleep.', targetCount: 20 },
      { title: 'Stage 3: Peak Conditioning Trial', criteria: 'Hit your personal fitness benchmark.', targetCount: 1 },
    ],
    boss: {
      code: 'boss_alpha_ice_bear',
      name: 'White',
      title: 'Hollow of the First Blade',
      description: 'Overcome physical inertia and hit your conditioning goal.',
      difficulty: 'hard',
      criteria: 'Achieve your configured physical endurance or strength target.',
      xpReward: 1200,
      currencyReward: 600,
      rewardItemCode: 'vanguard_chestplate',
      rewardSoldierCode: 'tank',
    },
  },
  {
    code: 'shadow_forest_creativity',
    name: 'Seireitei Creative District',
    description: 'Transform creative sparks into finished artifacts, writing, design, or art.',
    theme: 'shadow_forest',
    difficulty: 'hard',
    requiredRankOrder: 2,
    durationDays: 60,
    xpReward: 1400,
    currencyReward: 700,
    stages: [
      { title: 'Stage 1: Daily Sketches & Drafts', criteria: 'Produce 15 raw creative drafts without self-censorship.', targetCount: 15 },
      { title: 'Stage 2: Refinement & Craft', criteria: 'Polish 3 works to publishable quality.', targetCount: 3 },
    ],
    boss: {
      code: 'boss_archmage_kargalgan',
      name: 'Zommari Rureaux',
      title: 'Espada of Spiritual Mastery',
      description: 'Master deep knowledge synthesis and ship a creative magnum opus.',
      difficulty: 'legendary',
      criteria: 'Publish or present a complete creative or intellectual body of work.',
      xpReward: 2200,
      currencyReward: 1100,
      rewardItemCode: 'demon_king_daggers',
      rewardSoldierCode: 'tusk',
    },
  },
];

export async function runSeeds() {
  await withTransaction(async (client) => {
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
           evolution_stage = EXCLUDED.evolution_stage`,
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

    for (const ach of ACHIEVEMENTS) {
      await client.query(
        `INSERT INTO achievements (
           code, name, description, rarity, title_reward, xp_reward, currency_reward, icon, criteria
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           title_reward = EXCLUDED.title_reward,
           criteria = EXCLUDED.criteria`,
        [
          ach.code,
          ach.name,
          ach.description,
          ach.rarity,
          ach.titleReward,
          ach.xpReward,
          ach.currencyReward,
          ach.icon,
          JSON.stringify(ach.criteria),
        ]
      );
    }

    for (const d of TEMPLATE_DUNGEONS) {
      const { rows: existingDungeons } = await client.query(
        `SELECT id FROM dungeons WHERE user_id IS NULL AND code = $1`,
        [d.code]
      );
      let dungeonId = existingDungeons[0]?.id;
      if (!dungeonId) {
        const { rows: inserted } = await client.query(
          `INSERT INTO dungeons (
             user_id, code, name, description, environment_theme,
             difficulty, required_rank_order, duration_days, xp_reward, currency_reward, is_template
           ) VALUES (NULL,$1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)
           RETURNING id`,
          [
            d.code,
            d.name,
            d.description,
            d.theme,
            d.difficulty,
            d.requiredRankOrder,
            d.durationDays,
            d.xpReward,
            d.currencyReward,
          ]
        );
        dungeonId = inserted[0].id;
      } else {
        await client.query(
          `UPDATE dungeons SET
             name = $2, description = $3, environment_theme = $4,
             difficulty = $5, required_rank_order = $6, duration_days = $7,
             xp_reward = $8, currency_reward = $9
           WHERE id = $1`,
          [dungeonId, d.name, d.description, d.theme, d.difficulty, d.requiredRankOrder, d.durationDays, d.xpReward, d.currencyReward]
        );
      }

      for (let idx = 0; idx < d.stages.length; idx++) {
        const s = d.stages[idx];
        await client.query(
          `INSERT INTO dungeon_stages (dungeon_id, stage_number, title, completion_criteria, target_count)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (dungeon_id, stage_number) DO UPDATE SET
             title = EXCLUDED.title,
             completion_criteria = EXCLUDED.completion_criteria,
             target_count = EXCLUDED.target_count`,
          [dungeonId, idx + 1, s.title, s.criteria, s.targetCount]
        );
      }

      const { rows: existingBoss } = await client.query(
        `SELECT id FROM boss_encounters WHERE user_id IS NULL AND code = $1`,
        [d.boss.code]
      );
      if (!existingBoss.length) {
        await client.query(
          `INSERT INTO boss_encounters (
             user_id, dungeon_id, code, name, title, description,
             environment_theme, difficulty, max_hp, current_hp, real_world_criteria,
             xp_reward, currency_reward, reward_item_code, reward_soldier_code, status
           ) VALUES (NULL,$1,$2,$3,$4,$5,$6,$7,100,100,$8,$9,$10,$11,$12,'active')`,
          [
            dungeonId,
            d.boss.code,
            d.boss.name,
            d.boss.title,
            d.boss.description,
            d.theme,
            d.boss.difficulty,
            d.boss.criteria,
            d.boss.xpReward,
            d.boss.currencyReward,
            d.boss.rewardItemCode,
            d.boss.rewardSoldierCode,
          ]
        );
      } else {
        await client.query(
          `UPDATE boss_encounters SET
             dungeon_id = $2, name = $3, title = $4, description = $5,
             environment_theme = $6, difficulty = $7, real_world_criteria = $8,
             xp_reward = $9, currency_reward = $10,
             reward_item_code = $11, reward_soldier_code = $12
           WHERE id = $1`,
          [
            existingBoss[0].id,
            dungeonId,
            d.boss.name,
            d.boss.title,
            d.boss.description,
            d.theme,
            d.boss.difficulty,
            d.boss.criteria,
            d.boss.xpReward,
            d.boss.currencyReward,
            d.boss.rewardItemCode,
            d.boss.rewardSoldierCode,
          ]
        );
      }
    }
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
