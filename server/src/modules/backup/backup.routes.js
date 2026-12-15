import express from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

const BACKUP_TABLES = [
  { key: 'categories', table: 'life_categories', fields: ['slug','name','description','icon','color_hex','default_stats','is_default','is_archived','sort_order'], refs: {} },
  { key: 'worldRegions', table: 'world_regions', fields: ['category_id','slug','name','realm_theme','description','position_x','position_y','position_z','required_rank_order','is_unlocked','is_custom','unlocked_at'], refs: { category_id: ['categories', false] } },
  { key: 'goals', table: 'goals', fields: ['category_id','region_id','title','description','horizon','target_value','unit','start_date','due_date'], refs: { category_id: ['categories', false], region_id: ['worldRegions', false] } },
  { key: 'goalMilestones', table: 'goal_milestones', fields: ['goal_id','title','description','target_value','due_date','sort_order'], refs: { goal_id: ['goals', true] } },
  { key: 'campaigns', table: 'campaigns', fields: ['goal_id','category_id','region_id','title','description','difficulty','start_date','due_date','story_enabled'], refs: { goal_id: ['goals', false], category_id: ['categories', false], region_id: ['worldRegions', false] } },
  { key: 'campaignChapters', table: 'campaign_chapters', fields: ['campaign_id','chapter_number','title','description','completion_condition','due_date','operation_duration_hours'], refs: { campaign_id: ['campaigns', true] } },
  { key: 'campaignMissions', table: 'campaign_missions', fields: ['campaign_id','chapter_id','region_id','title','description','sort_order'], refs: { campaign_id: ['campaigns', true], chapter_id: ['campaignChapters', true], region_id: ['worldRegions', false] } },
  { key: 'projects', table: 'projects', fields: ['campaign_id','chapter_id','milestone_id','category_id','region_id','title','description','due_date'], refs: { campaign_id: ['campaigns', false], chapter_id: ['campaignChapters', false], milestone_id: ['goalMilestones', false], category_id: ['categories', false], region_id: ['worldRegions', false] } },
  { key: 'quests', table: 'quests', fields: ['category_id','campaign_id','chapter_id','milestone_id','project_id','region_id','region_ids','quest_type','name','description','difficulty','priority','start_date','due_date','estimated_minutes','reminder_minutes'], refs: { category_id: ['categories', false], campaign_id: ['campaigns', false], chapter_id: ['campaignChapters', false], milestone_id: ['goalMilestones', false], project_id: ['projects', false], region_id: ['worldRegions', false] } },
  { key: 'habits', table: 'habits', fields: ['category_id','region_id','region_ids','name','description','frequency','target_per_period','difficulty','is_active','reminder_time','reminder_times','days_of_week'], refs: { category_id: ['categories', false], region_id: ['worldRegions', false] } },
  { key: 'reminders', table: 'user_reminders', fields: ['title','notes','due_at','reminder_minutes'], refs: {} },
];

const importSchema = z.object({
  version: z.string().max(24).optional(),
  categories: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  worldRegions: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  goals: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  goalMilestones: z.array(z.record(z.string(), z.unknown())).max(5000).optional(),
  campaigns: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  campaignChapters: z.array(z.record(z.string(), z.unknown())).max(5000).optional(),
  campaignMissions: z.array(z.record(z.string(), z.unknown())).max(10000).optional(),
  projects: z.array(z.record(z.string(), z.unknown())).max(5000).optional(),
  quests: z.array(z.record(z.string(), z.unknown())).max(10000).optional(),
  questRecurrences: z.array(z.record(z.string(), z.unknown())).max(10000).optional(),
  habits: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  reminders: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  profile: z.record(z.string(), z.unknown()).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  dungeonTasks: z.array(z.record(z.string(), z.unknown())).max(2000).optional(),
  dungeonPathImages: z.array(z.record(z.string(), z.unknown())).max(20).optional(),
}).passthrough();

const rowsFor = (bundle, key) => Array.isArray(bundle[key]) ? bundle[key] : [];

async function buildIdMaps(client, userId, bundle) {
  const maps = {};
  for (const definition of BACKUP_TABLES) {
    const entries = rowsFor(bundle, definition.key);
    const ids = [...new Set(entries.map((row) => row?.id).filter((id) => z.string().uuid().safeParse(id).success))];
    const existing = await client.query(`SELECT id FROM ${definition.table} WHERE user_id=$1`, [userId]);
    const map = new Map(existing.rows.map((row) => [row.id, row.id]));
    if (ids.length) {
      const conflicts = await client.query(
        `SELECT id,user_id FROM ${definition.table} WHERE id=ANY($1::uuid[])`,
        [ids]
      );
      const owners = new Map(conflicts.rows.map((row) => [row.id, row.user_id]));
      for (const id of ids) map.set(id, owners.has(id) && owners.get(id) !== userId ? randomUUID() : id);
    }
    for (const row of entries) {
      if (!row?.id || !z.string().uuid().safeParse(row.id).success) map.set(`generated:${row?.title || row?.name || randomUUID()}`, randomUUID());
    }
    maps[definition.key] = map;
  }

  // Match default and custom user collections by slug when a backup is restored
  // after the account's seeded rows have been recreated with new IDs.
  for (const key of ['categories', 'worldRegions']) {
    const definition = BACKUP_TABLES.find((entry) => entry.key === key);
    const slugRows = await client.query(`SELECT id,slug FROM ${definition.table} WHERE user_id=$1`, [userId]);
    const bySlug = new Map(slugRows.rows.map((row) => [row.slug, row.id]));
    for (const row of rowsFor(bundle, key)) {
      if (row?.id && row?.slug && bySlug.has(row.slug)) maps[key].set(row.id, bySlug.get(row.slug));
    }
  }
  return maps;
}

async function importOwnedRows(client, userId, bundle, maps) {
  const counts = {};
  for (const definition of BACKUP_TABLES) {
    const entries = rowsFor(bundle, definition.key);
    let inserted = 0;
    for (const row of entries) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      if (definition.key === 'reminders') {
        const dueAt = new Date(row.due_at).getTime();
        if (!Number.isFinite(dueAt) || dueAt <= Date.now() || row.delivered_at || row.dismissed_at) continue;
      }
      const sourceId = z.string().uuid().safeParse(row.id).success ? row.id : null;
      const id = sourceId ? maps[definition.key].get(sourceId) : randomUUID();
      if (!id) continue;

      const values = { id, user_id: userId };
      let missingRequiredReference = false;
      for (const [column, [referenceKey, required]] of Object.entries(definition.refs)) {
        const sourceReference = row[column];
        const targetId = sourceReference ? maps[referenceKey]?.get(String(sourceReference)) || null : null;
        if (required && !targetId) missingRequiredReference = true;
        values[column] = targetId;
      }
      if (missingRequiredReference) continue;
      for (const field of definition.fields) {
        if (Object.hasOwn(values, field) || row[field] === undefined) continue;
        if (field === 'region_ids') {
          values[field] = JSON.stringify((row[field] || []).map((regionId) => maps.worldRegions.get(String(regionId))).filter(Boolean));
        } else {
          values[field] = ['days_of_week', 'reminder_times'].includes(field) ? JSON.stringify(row[field]) : row[field];
        }
      }

      const columns = Object.keys(values);
      const placeholders = columns.map((_, index) => `$${index + 1}`).join(',');
      const result = await client.query(
        `INSERT INTO ${definition.table}(${columns.join(',')}) VALUES(${placeholders}) ON CONFLICT DO NOTHING RETURNING id`,
        columns.map((column) => values[column])
      );
      inserted += result.rowCount;
    }
    counts[definition.key] = inserted;
  }

  for (const row of rowsFor(bundle, 'questRecurrences')) {
    const questId = row?.quest_id ? maps.quests.get(String(row.quest_id)) : null;
    if (!questId) continue;
    const result = await client.query(
      `INSERT INTO quest_recurrences(quest_id,frequency,interval_count,days_of_week,next_due_at,active)
       VALUES($1,$2,$3,$4::jsonb,$5,$6) ON CONFLICT(quest_id) DO NOTHING`,
      [questId, row.frequency || 'daily', row.interval_count || 1, JSON.stringify(row.days_of_week || []), row.next_due_at || null, row.active !== false]
    );
    counts.questRecurrences = (counts.questRecurrences || 0) + result.rowCount;
  }

  counts.dungeonTasks = 0;
  for (const row of rowsFor(bundle, 'dungeonTasks')) {
    if (!z.string().uuid().safeParse(row?.dungeon_id).success || !Array.isArray(row.tasks)) continue;
    const ownership = await client.query(
      'SELECT 1 FROM dungeons WHERE id=$1 AND (user_id=$2 OR user_id IS NULL)',
      [row.dungeon_id,userId]
    );
    if (!ownership.rowCount) continue;
    const regionId = row.region_id ? maps.worldRegions.get(String(row.region_id)) || null : null;
    const result = await client.query(
      `INSERT INTO user_dungeon_tasks(user_id,dungeon_id,tasks,region_id)
       VALUES($1,$2,$3::jsonb,$4) ON CONFLICT(user_id,dungeon_id) DO NOTHING`,
      [userId,row.dungeon_id,JSON.stringify(row.tasks.slice(0,100)),regionId]
    );
    counts.dungeonTasks += result.rowCount;
  }

  counts.dungeonPathImages = 0;
  for (const row of rowsFor(bundle, 'dungeonPathImages')) {
    const pathNumber = Number(row?.path_number);
    const imagePath = String(row?.image_path || '');
    if (!Number.isInteger(pathNumber) || pathNumber < 1 || pathNumber > 20 || !imagePath.startsWith('/') || imagePath.includes('..')) continue;
    const result = await client.query(
      `INSERT INTO user_dungeon_path_images(user_id,path_number,image_path)
       VALUES($1,$2,$3) ON CONFLICT(user_id,path_number) DO NOTHING`,
      [userId,pathNumber,imagePath.slice(0,1000)]
    );
    counts.dungeonPathImages += result.rowCount;
  }

  // Restore user preferences only. Device push subscriptions, timezone, account
  // credentials, progress, currency, inventory, and reward history stay local.
  const profile = bundle.profile || {};
  if (profile.display_name || Number.isInteger(Number(profile.daily_available_minutes))) {
    await client.query(
      `UPDATE user_profiles SET display_name=COALESCE($2,display_name),
         daily_available_minutes=CASE WHEN $3 BETWEEN 15 AND 960 THEN $3 ELSE daily_available_minutes END,
         updated_at=NOW() WHERE user_id=$1`,
      [userId, typeof profile.display_name === 'string' ? profile.display_name.slice(0, 120) : null, Number(profile.daily_available_minutes)]
    );
  }

  const allowedSettings = [
    'audio_enabled','autoplay_audio','reduced_audio','master_volume','music_volume','sfx_volume','bgm_track',
    'cinematics_enabled','reduced_motion','low_performance_mode','graphics_quality','fallback_2d_mode',
    'notifications_in_app','notifications_streak','streak_reminder_time','ai_mentor_enabled','ai_tone','privacy_lock',
  ];
  const settings = bundle.settings || {};
  const booleanSettings = new Set([
    'audio_enabled','autoplay_audio','reduced_audio','cinematics_enabled','reduced_motion','low_performance_mode',
    'fallback_2d_mode','notifications_in_app','notifications_streak','ai_mentor_enabled','privacy_lock',
  ]);
  const settingColumns = allowedSettings.filter((key) => {
    const value = settings[key];
    if (value === undefined) return false;
    if (booleanSettings.has(key)) return typeof value === 'boolean';
    if (['master_volume','music_volume','sfx_volume'].includes(key)) {
      return Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 1;
    }
    if (key === 'bgm_track') return ['number-one-bankai','escalon','clavar-la-espada','number-one','standup-be-strong','treachery'].includes(value);
    if (key === 'graphics_quality') return ['low','medium','ultra'].includes(value);
    if (key === 'ai_tone') return ['strict','balanced','supportive'].includes(value);
    if (key === 'streak_reminder_time') return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);
    return false;
  });
  if (settingColumns.length) {
    const assignments = settingColumns.map((column, index) => `${column}=$${index + 2}`).join(',');
    await client.query(
      `UPDATE system_settings SET ${assignments},updated_at=NOW() WHERE user_id=$1`,
      [userId, ...settingColumns.map((column) => settings[column])]
    );
  }
  return counts;
}

router.get('/export.json', asyncHandler(async (req, res) => {
  const userId = req.auth.userId;
  const [user,hunter,stats,profile,settings,categories,regions,goals,milestones,campaigns,chapters,missions,projects,quests,recurrences,habits,habitLogs,reminders,xpTx,inventory,army,claims] = await Promise.all([
    query('SELECT email FROM users WHERE id=$1',[userId]),
    query('SELECT * FROM hunter_profiles WHERE user_id=$1',[userId]),
    query('SELECT hs.* FROM hunter_stats hs JOIN hunter_profiles hp ON hp.id=hs.hunter_id WHERE hp.user_id=$1',[userId]),
    query('SELECT display_name,daily_available_minutes FROM user_profiles WHERE user_id=$1',[userId]),
    query('SELECT * FROM system_settings WHERE user_id=$1',[userId]),
    query('SELECT * FROM life_categories WHERE user_id=$1',[userId]),
    query('SELECT * FROM world_regions WHERE user_id=$1',[userId]),
    query('SELECT * FROM goals WHERE user_id=$1',[userId]),
    query('SELECT * FROM goal_milestones WHERE user_id=$1',[userId]),
    query('SELECT * FROM campaigns WHERE user_id=$1',[userId]),
    query('SELECT * FROM campaign_chapters WHERE user_id=$1',[userId]),
    query('SELECT * FROM campaign_missions WHERE user_id=$1',[userId]),
    query('SELECT * FROM projects WHERE user_id=$1',[userId]),
    query('SELECT * FROM quests WHERE user_id=$1',[userId]),
    query('SELECT qr.* FROM quest_recurrences qr JOIN quests q ON q.id=qr.quest_id WHERE q.user_id=$1',[userId]),
    query('SELECT * FROM habits WHERE user_id=$1',[userId]),
    query('SELECT hl.* FROM habit_logs hl WHERE hl.user_id=$1',[userId]),
    query('SELECT * FROM user_reminders WHERE user_id=$1',[userId]),
    query('SELECT * FROM xp_transactions WHERE user_id=$1 ORDER BY created_at DESC',[userId]),
    query('SELECT * FROM user_inventory WHERE user_id=$1',[userId]),
    query('SELECT * FROM user_shadow_army WHERE user_id=$1',[userId]),
    query('SELECT * FROM progression_claims WHERE user_id=$1',[userId]),
  ]);
  const [currencyTx,achievementUnlocks,questCompletions,activitySessions,bossVictories,dungeonRuns,dungeonTasks,dungeonPathImages,notifications,statHistory] = await Promise.all([
    query('SELECT * FROM currency_transactions WHERE user_id=$1 ORDER BY created_at DESC',[userId]),
    query('SELECT au.*,a.code,a.name,a.rarity,a.title_reward FROM achievement_unlocks au JOIN achievements a ON a.id=au.achievement_id WHERE au.user_id=$1',[userId]),
    query('SELECT * FROM quest_completions WHERE user_id=$1 ORDER BY completed_at DESC',[userId]),
    query('SELECT * FROM activity_sessions WHERE user_id=$1 ORDER BY created_at DESC',[userId]),
    query('SELECT bv.*,be.code,be.name FROM boss_victories bv JOIN boss_encounters be ON be.id=bv.boss_id WHERE bv.user_id=$1',[userId]),
    query('SELECT * FROM dungeon_runs WHERE user_id=$1 ORDER BY created_at DESC',[userId]),
    query('SELECT * FROM user_dungeon_tasks WHERE user_id=$1',[userId]),
    query('SELECT * FROM user_dungeon_path_images WHERE user_id=$1',[userId]),
    query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC',[userId]),
    query('SELECT * FROM stat_history WHERE user_id=$1 ORDER BY created_at DESC',[userId]),
  ]);
  const bundle = {
    format: 'soul-society-backup', version: '2.0.0', exportedAt: new Date().toISOString(),
    ownerEmail: user.rows[0]?.email || null,
    importPolicy: 'Imports restore task definitions and preferences only. Account identity, progression, rewards, claims, currency, inventory, achievements, and activity history are never overwritten.',
    profile: profile.rows[0] || null, settings: settings.rows[0] || null,
    hunter: hunter.rows[0] || null, stats: stats.rows[0] || null,
    categories: categories.rows, worldRegions: regions.rows, goals: goals.rows, goalMilestones: milestones.rows,
    campaigns: campaigns.rows, campaignChapters: chapters.rows, campaignMissions: missions.rows,
    projects: projects.rows, quests: quests.rows, questRecurrences: recurrences.rows,
    habits: habits.rows, habitLogs: habitLogs.rows, reminders: reminders.rows,
    xpTransactions: xpTx.rows, inventory: inventory.rows, shadowArmy: army.rows, progressionClaims: claims.rows,
    currencyTransactions: currencyTx.rows, achievementUnlocks: achievementUnlocks.rows,
    questCompletions: questCompletions.rows, activitySessions: activitySessions.rows,
    bossVictories: bossVictories.rows, dungeonRuns: dungeonRuns.rows, dungeonTasks: dungeonTasks.rows,
    dungeonPathImages: dungeonPathImages.rows, notifications: notifications.rows, statHistory: statHistory.rows,
  };
  res.setHeader('Content-Disposition', 'attachment; filename="soul-society-backup.json"');
  return ok(res,bundle);
}));

router.post('/import.json', asyncHandler(async (req,res) => {
  const parsed = importSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400,'INVALID_BACKUP','This backup file is not a supported Soul Society export.');
  const bundle = parsed.data;
  if (!bundle.version || !(bundle.categories || bundle.goals || bundle.quests || bundle.habits || bundle.campaigns)) {
    throw new AppError(400,'INVALID_BACKUP','The backup does not contain recognizable Soul Society data.');
  }
  const counts = await withTransaction(async (client) => {
    const maps = await buildIdMaps(client,req.auth.userId,bundle);
    return importOwnedRows(client,req.auth.userId,bundle,maps);
  });
  return ok(res,{ imported: counts, protectedDataPreserved: true });
}));

router.get('/export.csv', asyncHandler(async (req,res) => {
  const { rows } = await query(
    `SELECT id,name,quest_type,difficulty,status,xp_reward,actual_minutes,completed_at,created_at
     FROM quests WHERE user_id=$1 ORDER BY created_at DESC`,
    [req.auth.userId]
  );
  const esc=(value)=>`"${String(value ?? '').replace(/"/g,'""')}"`;
  const header='id,name,quest_type,difficulty,status,xp_reward,actual_minutes,completed_at,created_at';
  const lines=rows.map((row)=>[
    row.id,row.name,row.quest_type,row.difficulty,row.status,row.xp_reward,row.actual_minutes,
    row.completed_at ? new Date(row.completed_at).toISOString() : '',new Date(row.created_at).toISOString(),
  ].map(esc).join(','));
  res.setHeader('Content-Type','text/csv; charset=utf-8');
  res.setHeader('Content-Disposition','attachment; filename="soul-society-quests.csv"');
  return res.send([header,...lines].join('\n'));
}));

export default router;
