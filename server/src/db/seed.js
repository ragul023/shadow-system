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
    name: 'Awakened Steel Dagger',
    description: 'A balanced blade issued to newly awakened Hunters.',
    slotCode: 'main_weapon',
    rarity: 'common',
    setName: 'Awakening Set',
    statBonuses: { agility: 1, strength: 1 },
    visualConfig: { color: '#929AB5', glow: '#36B8FF', style: 'dagger' },
    unlockCondition: 'Initial Awakening',
    goldCost: 50,
    isCraftable: false,
  },
  {
    code: 'kasaka_venom_fang',
    name: "Kasaka's Venom Fang",
    description: 'Forged from the Blue Venom-Fanged Kasaka. Sharpens execution speed.',
    slotCode: 'main_weapon',
    rarity: 'rare',
    setName: 'Dungeon Slayer',
    statBonuses: { agility: 4, strength: 3, focus: 2 },
    visualConfig: { color: '#36B8FF', glow: '#1677FF', style: 'curved_fang' },
    unlockCondition: 'Defeat Blue Venom Kasaka or 250 Gold',
    goldCost: 250,
    isCraftable: true,
  },
  {
    code: 'knight_killer',
    name: 'Knight Killer',
    description: 'Armor-piercing dagger engineered for breaking heavy obstacles.',
    slotCode: 'secondary_weapon',
    rarity: 'epic',
    setName: 'Vanguard Arsenal',
    statBonuses: { strength: 5, discipline: 4, agility: 3 },
    visualConfig: { color: '#FFAA52', glow: '#F3C969', style: 'heavy_dagger' },
    unlockCondition: 'Reach C-Rank or craft with 600 Gold',
    goldCost: 600,
    isCraftable: true,
  },
  {
    code: 'demon_king_daggers',
    name: "Demon King's Daggers",
    description: 'Twin lightning-forged blades radiating overwhelming precision.',
    slotCode: 'main_weapon',
    rarity: 'legendary',
    setName: 'Baran Relics',
    statBonuses: { agility: 9, intelligence: 6, focus: 7 },
    visualConfig: { color: '#36B8FF', glow: '#F3C969', style: 'twin_storm' },
    unlockCondition: 'Defeat Demon Castle Sovereign or 1,800 Gold',
    goldCost: 1800,
    isCraftable: true,
  },
  {
    code: 'kamish_wrath',
    name: "Kamish's Wrath",
    description: 'A mythical relic carved from calamity itself.',
    slotCode: 'main_weapon',
    rarity: 'mythical',
    setName: 'Dragon Sovereign',
    statBonuses: { strength: 14, agility: 12, discipline: 10 },
    visualConfig: { color: '#702DAB', glow: '#FFAA52', style: 'mythic_blade' },
    unlockCondition: 'Reach S-Rank or 4,500 Gold',
    goldCost: 4500,
    isCraftable: false,
  },
  {
    code: 'initiate_coat',
    name: 'Initiate Hunter Coat',
    description: 'Lightweight tactical coat suited for daily training.',
    slotCode: 'outfit',
    rarity: 'common',
    setName: 'Awakening Set',
    statBonuses: { vitality: 1, discipline: 1 },
    visualConfig: { primary: '#13182B', accent: '#36B8FF' },
    unlockCondition: 'Initial Awakening',
    goldCost: 40,
    isCraftable: false,
  },
  {
    code: 'vanguard_chestplate',
    name: 'Vanguard System Plate',
    description: 'Reinforced holographic plating stabilizing stamina under pressure.',
    slotCode: 'chest_armor',
    rarity: 'rare',
    setName: 'Vanguard Arsenal',
    statBonuses: { vitality: 5, discipline: 4 },
    visualConfig: { primary: '#182442', accent: '#36B8FF' },
    unlockCondition: '350 Gold or D-Rank milestone',
    goldCost: 350,
    isCraftable: true,
  },
  {
    code: 'red_knight_helm',
    name: 'Blood-Red Commander Helm',
    description: 'Symbol of unyielding focus during intense boss battles.',
    slotCode: 'helmet',
    rarity: 'epic',
    setName: 'Crimson Citadel',
    statBonuses: { focus: 6, wisdom: 5, strength: 3 },
    visualConfig: { primary: '#2D142C', accent: '#FF6B6B' },
    unlockCondition: 'Defeat Blood-Red Commander Igris',
    goldCost: 900,
    isCraftable: false,
  },
  {
    code: 'precision_gauntlets',
    name: 'Chronos Execution Gauntlets',
    description: 'Accelerates deep-work execution and deliberate craft.',
    slotCode: 'gloves',
    rarity: 'uncommon',
    setName: 'Awakening Set',
    statBonuses: { creativity: 3, agility: 2 },
    visualConfig: { primary: '#13182B', accent: '#48D597' },
    unlockCondition: '180 Gold',
    goldCost: 180,
    isCraftable: true,
  },
  {
    code: 'phantom_striders',
    name: 'Phantom Strider Boots',
    description: 'Silent boots built for relentless daily momentum.',
    slotCode: 'boots',
    rarity: 'rare',
    setName: 'Shadow Recon',
    statBonuses: { agility: 5, vitality: 3 },
    visualConfig: { primary: '#0D1020', accent: '#702DAB' },
    unlockCondition: '420 Gold',
    goldCost: 420,
    isCraftable: true,
  },
  {
    code: 'system_signet',
    name: 'Architect Signet Ring',
    description: 'Resonates with structured thinking and wisdom.',
    slotCode: 'accessories',
    rarity: 'epic',
    setName: 'Sovereign Relics',
    statBonuses: { intelligence: 6, wisdom: 6, creativity: 4 },
    visualConfig: { primary: '#F3C969', accent: '#36B8FF' },
    unlockCondition: '950 Gold',
    goldCost: 950,
    isCraftable: true,
  },
  {
    code: 'holographic_pulse_aura',
    name: 'System Pulse Aura',
    description: 'A crisp cyan resonance field encircling focused Hunters.',
    slotCode: 'aura',
    rarity: 'rare',
    setName: 'System Core',
    statBonuses: { focus: 4, discipline: 4 },
    visualConfig: { color: '#36B8FF', intensity: 0.7 },
    unlockCondition: 'Reach C-Rank or 500 Gold',
    goldCost: 500,
    isCraftable: false,
  },
  {
    code: 'shadow_monarch_mantle',
    name: 'Abyssal Shadow Mantle',
    description: 'Living violet-black darkness answering only to a Sovereign.',
    slotCode: 'aura',
    rarity: 'divine',
    setName: 'Shadow Monarch',
    statBonuses: { strength: 10, intelligence: 10, discipline: 10, focus: 10 },
    visualConfig: { color: '#702DAB', intensity: 1.0 },
    unlockCondition: 'Reach Monarch Rank or 8,000 Gold',
    goldCost: 8000,
    isCraftable: false,
  },
];

const SHADOW_SOLDIERS = [
  {
    code: 'igris',
    name: 'Igris',
    title: 'Blood-Red Commander',
    rarity: 'epic',
    description: 'A chivalrous shadow knight born from unbroken 30-day discipline.',
    specialAbility: 'Oath of Mastery: +10% Focus & Discipline insight during deep work.',
    unlockCondition: 'Defeat the Crimson Citadel Boss or achieve a 30-day streak.',
    visualConfig: { primary: '#1E1133', accent: '#FF4E6A', plume: true },
    powerRating: 240,
  },
  {
    code: 'tank',
    name: 'Tank',
    title: 'Armored Ice Beast',
    rarity: 'rare',
    description: 'An unstoppable vanguard forged in physical endurance.',
    specialAbility: 'Glacial Fortitude: Protects recovery momentum on demanding weeks.',
    unlockCondition: 'Defeat the Frozen Endurance Boss.',
    visualConfig: { primary: '#13263E', accent: '#36B8FF', scale: 1.25 },
    powerRating: 180,
  },
  {
    code: 'iron',
    name: 'Iron',
    title: 'Bulwark Sentinel',
    rarity: 'rare',
    description: 'Stalwart shieldbearer who stands firm against procrastination.',
    specialAbility: 'Iron Guard: Amplifies consistency rewards on habit streaks.',
    unlockCondition: 'Complete the 30-Day Consistency Dungeon.',
    visualConfig: { primary: '#1A1F35', accent: '#48D597', shield: true },
    powerRating: 190,
  },
  {
    code: 'tusk',
    name: 'Tusk',
    title: 'High Orc Archmage',
    rarity: 'legendary',
    description: 'A towering caster embodying deep intellectual synthesis and study.',
    specialAbility: 'Hymn of Knowledge: Boosts Intelligence & Wisdom quest milestones.',
    unlockCondition: 'Complete 2 Major Learning Campaigns or defeat High Shaman Boss.',
    visualConfig: { primary: '#2B143D', accent: '#F3C969', orb: true },
    powerRating: 320,
  },
  {
    code: 'beru',
    name: 'Beru',
    title: 'Marshal of the Abyss',
    rarity: 'mythical',
    description: 'Relentless execution speed and supreme devotion to the Sovereign.',
    specialAbility: 'Apex Execution: Unlocks Marshal mastery tier & high-rank aura.',
    unlockCondition: 'Defeat the Jeju Pinnacle Boss or reach S-Rank.',
    visualConfig: { primary: '#0D0B1A', accent: '#702DAB', wings: true },
    powerRating: 480,
  },
  {
    code: 'bellion',
    name: 'Bellion',
    title: 'Grand Marshal of Shadows',
    rarity: 'divine',
    description: 'First shadow ever born, awarded only to true Monarchs of self-mastery.',
    specialAbility: 'Sovereign Authority: Symbol of complete life-system mastery.',
    unlockCondition: 'Reach Monarch or Shadow Monarch rank.',
    visualConfig: { primary: '#070512', accent: '#9E4CFF', wings: true, crown: true },
    powerRating: 750,
  },
];

const ACHIEVEMENTS = [
  {
    code: 'first_awakening',
    name: 'Double Awakening',
    description: 'Accept the System and complete your first real-world quest.',
    rarity: 'common',
    titleReward: 'Awakened Challenger',
    xpReward: 100,
    currencyReward: 75,
    icon: 'Sparkles',
    criteria: { questsCompleted: 1 },
  },
  {
    code: 'iron_will_7',
    name: 'Seven-Day Iron Will',
    description: 'Maintain an active Hunter streak for 7 consecutive days.',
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
    description: 'Defeat your first major real-world Boss Encounter.',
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
    description: 'Ascend to C-Rank Hunter status.',
    rarity: 'epic',
    titleReward: 'Vanguard Hunter',
    xpReward: 500,
    currencyReward: 350,
    icon: 'Shield',
    criteria: { minRankOrder: 3 },
  },
  {
    code: 'rank_s_apex',
    name: 'Tenth Seat of Power',
    description: 'Achieve S-Rank Hunter status.',
    rarity: 'legendary',
    titleReward: 'S-Rank Sovereign',
    xpReward: 2000,
    currencyReward: 1500,
    icon: 'Crown',
    criteria: { minRankOrder: 6 },
  },
  {
    code: 'shadow_commander',
    name: 'Arise',
    description: 'Command at least 3 Shadow Soldiers in your army.',
    rarity: 'legendary',
    titleReward: 'Shadow Commander',
    xpReward: 1200,
    currencyReward: 800,
    icon: 'Ghost',
    criteria: { shadowCount: 3 },
  },
];

const TEMPLATE_DUNGEONS = [
  {
    code: 'consistency_gate_30',
    name: '30-Day Consistency Gate',
    description: 'Forge unbreakable daily habits across thirty disciplined days.',
    theme: 'ancient_ruins',
    difficulty: 'normal',
    requiredRankOrder: 1,
    durationDays: 30,
    xpReward: 800,
    currencyReward: 400,
    stages: [
      { title: 'Week 1: Establish the Baseline', criteria: 'Complete 7 days of core daily quests without skipping two days in a row.', targetCount: 7 },
      { title: 'Week 2: Resist the Drift', criteria: 'Log 14 total consistency days and complete 3 focus sessions.', targetCount: 7 },
      { title: 'Weeks 3–4: Iron Autonomy', criteria: 'Finish 30 cumulative disciplined days and defeat the Gate Guardian.', targetCount: 16 },
    ],
    boss: {
      code: 'boss_gate_sentinel',
      name: 'Iron Guardian Baruka',
      title: 'Warden of Consistency',
      description: 'Test of sustained daily execution over 30 days.',
      difficulty: 'hard',
      criteria: 'Complete all 3 stages of the 30-Day Consistency Gate.',
      xpReward: 1000,
      currencyReward: 500,
      rewardItemCode: 'kasaka_venom_fang',
      rewardSoldierCode: 'iron',
    },
  },
  {
    code: 'programming_citadel_90',
    name: '90-Day Engineering Citadel',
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
      name: 'Blood-Red Commander Igris',
      title: 'Knight of Technical Mastery',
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
    name: 'Frozen Endurance Cavern',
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
      name: 'Alpha Frost Behemoth',
      title: 'Sovereign of Endurance',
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
    name: 'Shadow Forest of Creation',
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
      name: 'High Shaman Kargalgan',
      title: 'Keeper of Arcane Synthesis',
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
           rarity = EXCLUDED.rarity,
           stat_bonuses = EXCLUDED.stat_bonuses,
           visual_config = EXCLUDED.visual_config,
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
      }

      for (let idx = 0; idx < d.stages.length; idx++) {
        const s = d.stages[idx];
        await client.query(
          `INSERT INTO dungeon_stages (dungeon_id, stage_number, title, completion_criteria, target_count)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (dungeon_id, stage_number) DO NOTHING`,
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
      }
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSeeds()
    .then(() => {
      console.log('[SEED] Shadow System catalogs seeded successfully.');
      return pool.end();
    })
    .catch((err) => {
      console.error('[SEED] Failed:', err);
      process.exit(1);
    });
}
