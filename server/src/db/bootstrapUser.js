const DEFAULT_LIFE_CATEGORIES = [
  {
    slug: 'career',
    name: 'Career & Profession',
    description: 'Professional mastery, work impact, interviews, and leadership.',
    icon: 'Briefcase',
    colorHex: '#36B8FF',
    stats: { intelligence: 0.4, discipline: 0.3, wisdom: 0.3 },
    regionTheme: 'citadel',
    pos: [0, 0.5, -5.5],
    rankOrder: 1,
  },
  {
    slug: 'education',
    name: 'Education & Learning',
    description: 'Deep study, technical skills, courses, and structured knowledge.',
    icon: 'BookOpen',
    colorHex: '#1677FF',
    stats: { intelligence: 0.6, wisdom: 0.4 },
    regionTheme: 'arcane_library',
    pos: [4.5, 1.1, -3.5],
    rankOrder: 1,
  },
  {
    slug: 'fitness',
    name: 'Fitness & Physical',
    description: 'Strength training, conditioning, mobility, and recovery.',
    icon: 'Dumbbell',
    colorHex: '#FFAA52',
    stats: { strength: 0.5, vitality: 0.3, agility: 0.2 },
    regionTheme: 'frozen_spire',
    pos: [-4.8, 0.8, -3.2],
    rankOrder: 1,
  },
  {
    slug: 'mental_growth',
    name: 'Mental Growth & Mindset',
    description: 'Emotional resilience, reflection, meditation, and clarity.',
    icon: 'Brain',
    colorHex: '#9E4CFF',
    stats: { wisdom: 0.5, focus: 0.3, discipline: 0.2 },
    regionTheme: 'astral_sanctum',
    pos: [5.5, 1.4, 1.5],
    rankOrder: 2,
  },
  {
    slug: 'finance',
    name: 'Finance & Wealth',
    description: 'Budgeting, saving, investing, and long-term financial discipline.',
    icon: 'Coins',
    colorHex: '#F3C969',
    stats: { discipline: 0.5, wisdom: 0.5 },
    regionTheme: 'golden_vault',
    pos: [-5.5, 0.4, 1.8],
    rankOrder: 2,
  },
  {
    slug: 'projects',
    name: 'Projects & Building',
    description: 'Shipping software, hardware, products, and tangible creations.',
    icon: 'Hammer',
    colorHex: '#48D597',
    stats: { creativity: 0.4, intelligence: 0.3, focus: 0.3 },
    regionTheme: 'forge_island',
    pos: [3.2, 0.7, 4.8],
    rankOrder: 1,
  },
  {
    slug: 'relationships',
    name: 'Relationships & Social',
    description: 'Meaningful connections, family, communication, and community.',
    icon: 'Users',
    colorHex: '#FF6B9D',
    stats: { wisdom: 0.5, vitality: 0.3, creativity: 0.2 },
    regionTheme: 'crimson_garden',
    pos: [-3.2, 0.6, 4.8],
    rankOrder: 2,
  },
  {
    slug: 'habits',
    name: 'Habits & Discipline',
    description: 'Daily rituals, sleep hygiene, time blocks, and self-command.',
    icon: 'Flame',
    colorHex: '#36B8FF',
    stats: { discipline: 0.6, vitality: 0.4 },
    regionTheme: 'iron_bastion',
    pos: [0, 0.2, 5.8],
    rankOrder: 1,
  },
  {
    slug: 'creativity',
    name: 'Creativity & Hobbies',
    description: 'Art, music, writing, design, and experimental play.',
    icon: 'Palette',
    colorHex: '#B86BFF',
    stats: { creativity: 0.7, focus: 0.3 },
    regionTheme: 'prism_isle',
    pos: [6.8, 1.8, -1.0],
    rankOrder: 3,
  },
  {
    slug: 'personal_dev',
    name: 'Personal Development',
    description: 'Life strategy, values alignment, and deliberate evolution.',
    icon: 'Compass',
    colorHex: '#702DAB',
    stats: { wisdom: 0.4, discipline: 0.3, focus: 0.3 },
    regionTheme: 'monarch_horizon',
    pos: [-6.8, 1.6, -0.8],
    rankOrder: 3,
  },
];

/**
 * Provision all initial Hunter System entities for a newly created user
 * inside an active PostgreSQL transaction.
 */
export async function bootstrapHunterAccount(client, user, displayName = 'Awakened Hunter') {
  const { rows: existing } = await client.query(
    'SELECT id FROM hunter_profiles WHERE user_id = $1',
    [user.id]
  );
  if (existing.length > 0) return existing[0];

  await client.query(
    `INSERT INTO user_profiles (user_id, display_name, timezone)
     VALUES ($1, $2, 'UTC')
     ON CONFLICT (user_id) DO NOTHING`,
    [user.id, displayName]
  );

  await client.query(
    `INSERT INTO system_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [user.id]
  );

  const { rows: rankRows } = await client.query(
    `SELECT id, code, title, evolution_stage FROM hunter_ranks WHERE code = 'E' LIMIT 1`
  );
  const rankE = rankRows[0];

  const { rows: hunterRows } = await client.query(
    `INSERT INTO hunter_profiles (
       user_id, hunter_name, current_rank_id, evolution_stage, active_title, unlocked_titles
     ) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      user.id,
      displayName,
      rankE?.id || null,
      rankE?.evolution_stage || 1,
      rankE?.title || 'Awakened Weakest',
      JSON.stringify([rankE?.title || 'Awakened Weakest']),
    ]
  );
  const hunter = hunterRows[0];

  await client.query(
    `INSERT INTO hunter_stats (hunter_id) VALUES ($1) ON CONFLICT (hunter_id) DO NOTHING`,
    [hunter.id]
  );

  await client.query(
    `INSERT INTO hunter_evolution_history (user_id, hunter_id, evolution_stage, rank_code, title_earned)
     VALUES ($1, $2, 1, 'E', 'Awakened Weakest')
     ON CONFLICT (hunter_id, evolution_stage) DO NOTHING`,
    [user.id, hunter.id]
  );

  // Headquarters region (always unlocked)
  await client.query(
    `INSERT INTO world_regions (
       user_id, slug, name, realm_theme, description, position_x, position_y, position_z, required_rank_order, is_unlocked, unlocked_at
     ) VALUES ($1, 'headquarters', 'Hunter Headquarters', 'throne_room', 'Central holographic command nexus.', 0, 0, 0, 1, TRUE, NOW())
     ON CONFLICT (user_id, slug) DO NOTHING`,
    [user.id]
  );

  const categoryMap = {};
  for (let i = 0; i < DEFAULT_LIFE_CATEGORIES.length; i++) {
    const cat = DEFAULT_LIFE_CATEGORIES[i];
    const { rows: catRows } = await client.query(
      `INSERT INTO life_categories (
         user_id, slug, name, description, icon, color_hex, default_stats, is_default, sort_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE,$8)
       ON CONFLICT (user_id, slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [
        user.id,
        cat.slug,
        cat.name,
        cat.description,
        cat.icon,
        cat.colorHex,
        JSON.stringify(cat.stats),
        i + 1,
      ]
    );
    categoryMap[cat.slug] = catRows[0].id;

    await client.query(
      `INSERT INTO world_regions (
         user_id, category_id, slug, name, realm_theme, description,
         position_x, position_y, position_z, required_rank_order, is_unlocked, unlocked_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (user_id, slug) DO NOTHING`,
      [
        user.id,
        catRows[0].id,
        cat.slug,
        cat.name,
        cat.regionTheme,
        cat.description,
        cat.pos[0],
        cat.pos[1],
        cat.pos[2],
        cat.rankOrder,
        cat.rankOrder <= 1,
        cat.rankOrder <= 1 ? new Date() : null,
      ]
    );
  }

  // Starter equipment
  const starterCodes = [
    { code: 'steel_practice_dagger', slot: 'main_weapon' },
    { code: 'initiate_coat', slot: 'outfit' },
  ];
  for (const starter of starterCodes) {
    const { rows: itemRows } = await client.query(
      'SELECT id FROM inventory_items WHERE code = $1 LIMIT 1',
      [starter.code]
    );
    if (itemRows[0]) {
      const { rows: invRows } = await client.query(
        `INSERT INTO user_inventory (user_id, item_id, quantity, acquired_via)
         VALUES ($1,$2,1,'awakening')
         ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity
         RETURNING id`,
        [user.id, itemRows[0].id]
      );
      await client.query(
        `INSERT INTO equipped_items (user_id, slot_code, user_inventory_id)
         VALUES ($1,$2,$3)
         ON CONFLICT (user_id, slot_code) DO NOTHING`,
        [user.id, starter.slot, invRows[0].id]
      );
    }
  }

  // Starter Campaign & Quests so the user immediately enters a living RPG world
  const { rows: goalRows } = await client.query(
    `INSERT INTO goals (user_id, category_id, title, description, horizon, target_value, unit)
     VALUES ($1,$2,'Awaken the Hunter System','Establish daily momentum across deep work, physical vitality, and deliberate growth.','monthly',100,'%')
     RETURNING id`,
    [user.id, categoryMap.personal_dev]
  );

  const { rows: campaignRows } = await client.query(
    `INSERT INTO campaigns (user_id, goal_id, category_id, title, description, difficulty)
     VALUES ($1,$2,$3,'Prologue: Path of the Awakened','Turn core daily intentions into measurable RPG quests and conquer your first milestone.','normal')
     RETURNING id`,
    [user.id, goalRows[0].id, categoryMap.personal_dev]
  );

  await client.query(
    `INSERT INTO campaign_chapters (user_id, campaign_id, chapter_number, title, description, completion_condition, status)
     VALUES
       ($1,$2,1,'Chapter I: System Calibration','Complete your first three daily actions and record a focused timer session.','Complete 3 quests','in_progress'),
       ($1,$2,2,'Chapter II: Iron Consistency','Build a 7-day habit streak and challenge the 30-Day Consistency Gate.','Reach 7-day streak','locked')`,
    [user.id, campaignRows[0].id]
  );

  await client.query(
    `INSERT INTO quests (
       user_id, category_id, campaign_id, source_type, quest_type,
       name, description, difficulty, priority, status, estimated_minutes,
       xp_reward, currency_reward, stat_rewards
     ) VALUES
       ($1,$2,$3,'system','daily_main','Deep Focus Protocol: 45m Uninterrupted Work','Eliminate distractions and complete one meaningful block on your highest-priority project.','normal',1,'available',45,75,30,'{"focus":0.5,"intelligence":0.3,"discipline":0.2}'::jsonb),
       ($1,$4,$3,'system','daily_secondary','Physical Conditioning: 30m Strength or Mobility','Train your body to build real-world stamina and vitality.','easy',2,'available',30,45,18,'{"strength":0.5,"vitality":0.3,"agility":0.2}'::jsonb),
       ($1,$5,$3,'system','side','Define Your First Major Real-World Goal','Visit Campaigns and structure one concrete ambition into chapters and milestones.','easy',2,'available',15,40,20,'{"wisdom":0.5,"discipline":0.5}'::jsonb)`,
    [user.id, categoryMap.projects, campaignRows[0].id, categoryMap.fitness, categoryMap.personal_dev]
  );

  await client.query(
    `INSERT INTO habits (user_id, category_id, name, description, frequency, difficulty, stat_rewards)
     VALUES
       ($1,$2,'Morning System Review','Review today''s main quest and set clear priorities.','daily','trivial','{"discipline":0.6,"focus":0.4}'::jsonb),
       ($1,$3,'Hydration & Restorative Sleep','Protect physical vitality and cognitive recovery.','daily','easy','{"vitality":0.7,"discipline":0.3}'::jsonb)`,
    [user.id, categoryMap.habits, categoryMap.fitness]
  );

  await client.query(
    `INSERT INTO notifications (user_id, type, title, message)
     VALUES ($1,'system','[SYSTEM] Welcome, Player.','Your private Hunter Universe has been initialized. Complete your daily missions to begin your evolution.')`,
    [user.id]
  );

  return hunter;
}
