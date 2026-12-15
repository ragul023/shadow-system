import express from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: regions } = await query(
      `SELECT wr.*, lc.color_hex, lc.icon,
              (SELECT COUNT(*)::int FROM quests q WHERE (q.region_ids @> jsonb_build_array(wr.id::text) OR (jsonb_array_length(q.region_ids)=0 AND q.region_id=wr.id)) AND q.is_archived = FALSE AND q.status != 'completed') AS active_quests,
              (SELECT COUNT(*)::int FROM quests q WHERE (q.region_ids @> jsonb_build_array(wr.id::text) OR (jsonb_array_length(q.region_ids)=0 AND q.region_id=wr.id)) AND q.is_archived = FALSE) AS total_quests,
              (SELECT COUNT(*)::int FROM quests q WHERE (q.region_ids @> jsonb_build_array(wr.id::text) OR (jsonb_array_length(q.region_ids)=0 AND q.region_id=wr.id)) AND q.is_archived = FALSE AND q.status = 'completed') AS completed_quests,
              (SELECT COUNT(DISTINCT c.id)::int FROM campaigns c WHERE c.user_id = wr.user_id AND c.status = 'active' AND (c.region_id = wr.id OR EXISTS (SELECT 1 FROM campaign_missions cm WHERE cm.campaign_id = c.id AND cm.region_id = wr.id))) AS active_campaigns,
              (SELECT COUNT(*)::int FROM campaign_missions cm WHERE cm.user_id = wr.user_id AND cm.region_id = wr.id) AS campaign_missions,
              (SELECT COUNT(*)::int FROM campaign_missions cm WHERE cm.user_id = wr.user_id AND cm.region_id = wr.id AND cm.is_completed) AS completed_campaign_missions,
              (SELECT COUNT(*)::int FROM habits h WHERE (h.region_ids @> jsonb_build_array(wr.id::text) OR (jsonb_array_length(h.region_ids)=0 AND h.region_id=wr.id)) AND h.is_active = TRUE) AS active_habits,
              (SELECT COUNT(*)::int FROM goals g WHERE g.region_id = wr.id AND g.status != 'archived') AS total_goals,
              ((SELECT COALESCE(SUM(tx.amount), 0) FROM xp_transactions tx WHERE tx.user_id = wr.user_id AND tx.region_id = wr.id AND tx.amount > 0)
               + (SELECT COALESCE(SUM(ra.xp_amount), 0) FROM realm_reward_allocations ra WHERE ra.user_id=wr.user_id AND ra.region_id=wr.id))::bigint AS xp_earned,
              ((SELECT COALESCE(SUM(tx.amount), 0) FROM currency_transactions tx WHERE tx.user_id = wr.user_id AND tx.region_id = wr.id AND tx.amount > 0)
               + (SELECT COALESCE(SUM(ra.coins_amount), 0) FROM realm_reward_allocations ra WHERE ra.user_id=wr.user_id AND ra.region_id=wr.id))::bigint AS coins_earned,
              (SELECT COUNT(*)::int FROM user_dungeon_tasks udt WHERE udt.user_id = wr.user_id AND udt.region_id = wr.id) AS incursion_operations
       FROM world_regions wr
       LEFT JOIN life_categories lc ON lc.id = wr.category_id
       WHERE wr.user_id = $1
       ORDER BY wr.required_rank_order ASC, wr.created_at ASC`,
      [req.auth.userId]
    );
    return ok(res, regions.map((region) => ({ ...region, required_rank_order: 1, is_unlocked: true })));
  })
);

router.post(
  '/',
  validateBody(
    z.object({
      name: z.string().min(2).max(96),
      description: z.string().max(500).optional(),
      categoryId: z.string().uuid().nullable().optional(),
      realmTheme: z.string().max(48).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const slug = `custom_${Date.now().toString(36)}`;
    const angle = Math.random() * Math.PI * 2;
    const radius = 5.5 + Math.random() * 2.5;
    const { rows } = await query(
      `INSERT INTO world_regions (
         user_id, category_id, slug, name, realm_theme, description,
         position_x, position_y, position_z, required_rank_order, is_unlocked, is_custom, unlocked_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,1,TRUE,TRUE,NOW()) RETURNING *`,
      [
        req.auth.userId,
        req.body.categoryId || null,
        slug,
        req.body.name,
        req.body.realmTheme || 'custom_isle',
        req.body.description || '',
        Number((Math.cos(angle) * radius).toFixed(2)),
        Number((0.5 + Math.random() * 1.4).toFixed(2)),
        Number((Math.sin(angle) * radius).toFixed(2)),
      ]
    );
    return created(res, rows[0]);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows: regionRows } = await query(
      `SELECT wr.*, lc.color_hex, lc.icon
       FROM world_regions wr
       LEFT JOIN life_categories lc ON lc.id = wr.category_id
       WHERE wr.id = $1 AND wr.user_id = $2`,
      [req.params.id, req.auth.userId]
    );
    const region = regionRows[0]
      ? { ...regionRows[0], required_rank_order: 1, is_unlocked: true }
      : null;
    if (!region) throw new AppError(404, 'REGION_NOT_FOUND', 'World region not found.');

    const [questResult, campaignResult, campaignTaskResult, habitResult, goalResult, incursionResult] = await Promise.all([
      query(`SELECT q.id, q.name, q.status, q.xp_reward, q.currency_reward, q.quest_type, q.completed_at,
                    ((SELECT COALESCE(SUM(tx.amount),0) FROM xp_transactions tx WHERE tx.user_id=q.user_id AND tx.region_id=$2 AND tx.source_id=q.id AND tx.source_type IN ('quest','quest_sync','sync'))
                     + (SELECT COALESCE(SUM(ra.xp_amount),0) FROM realm_reward_allocations ra WHERE ra.user_id=q.user_id AND ra.region_id=$2 AND ra.source_id=q.id AND ra.source_type='quest'))::int AS xp_earned,
                    ((SELECT COALESCE(SUM(tx.amount),0) FROM currency_transactions tx WHERE tx.user_id=q.user_id AND tx.region_id=$2 AND tx.source_id=q.id AND tx.source_type IN ('quest','quest_sync','sync') AND tx.amount>0)
                     + (SELECT COALESCE(SUM(ra.coins_amount),0) FROM realm_reward_allocations ra WHERE ra.user_id=q.user_id AND ra.region_id=$2 AND ra.source_id=q.id AND ra.source_type='quest'))::int AS coins_earned
             FROM quests q WHERE q.user_id = $1 AND (q.region_ids @> jsonb_build_array(($2::uuid)::text) OR (jsonb_array_length(q.region_ids)=0 AND q.region_id=$2::uuid)) AND q.is_archived = FALSE
             ORDER BY q.created_at DESC LIMIT 100`, [req.auth.userId, region.id]),
      query(`SELECT DISTINCT c.id, c.title, c.status, c.progress_pct, c.created_at FROM campaigns c
             LEFT JOIN campaign_missions cm ON cm.campaign_id = c.id AND cm.region_id = $2
             WHERE c.user_id = $1 AND (c.region_id = $2 OR cm.id IS NOT NULL) AND c.status != 'archived'
             ORDER BY c.created_at DESC`, [req.auth.userId, region.id]),
      query(`SELECT id, title, is_completed, completed_at FROM campaign_missions
             WHERE user_id = $1 AND region_id = $2 ORDER BY created_at DESC`, [req.auth.userId, region.id]),
      query(`SELECT h.id, h.name, h.current_streak, h.longest_streak,
                    (SELECT COUNT(*)::int FROM habit_logs hl WHERE hl.habit_id = h.id) AS checkins,
                    ((SELECT COALESCE(SUM(xp.amount),0) FROM xp_transactions xp WHERE xp.source_type='habit' AND xp.source_id=h.id AND xp.user_id=h.user_id AND xp.region_id=$2)
                     + (SELECT COALESCE(SUM(ra.xp_amount),0) FROM realm_reward_allocations ra WHERE ra.source_type='habit' AND ra.source_id=h.id AND ra.user_id=h.user_id AND ra.region_id=$2))::int AS xp_earned,
                    ((SELECT COALESCE(SUM(ct.amount),0) FROM currency_transactions ct WHERE ct.source_type='habit' AND ct.source_id=h.id AND ct.user_id=h.user_id AND ct.region_id=$2 AND ct.amount>0)
                     + (SELECT COALESCE(SUM(ra.coins_amount),0) FROM realm_reward_allocations ra WHERE ra.source_type='habit' AND ra.source_id=h.id AND ra.user_id=h.user_id AND ra.region_id=$2))::int AS coins_earned
             FROM habits h WHERE h.user_id = $1 AND (h.region_ids @> jsonb_build_array(($2::uuid)::text) OR (jsonb_array_length(h.region_ids)=0 AND h.region_id=$2::uuid)) ORDER BY h.created_at DESC`, [req.auth.userId, region.id]),
      query(`SELECT g.id, g.title, g.status, g.current_value, g.target_value, g.unit,
                    (SELECT COALESCE(SUM(xp.amount),0)::int FROM xp_transactions xp JOIN goal_milestones gm ON gm.id = xp.source_id WHERE xp.source_type = 'milestone' AND gm.goal_id = g.id AND xp.region_id = g.region_id) AS xp_earned,
                    (SELECT COALESCE(SUM(ct.amount),0)::int FROM currency_transactions ct JOIN goal_milestones gm ON gm.id = ct.source_id WHERE ct.source_type = 'milestone' AND gm.goal_id = g.id AND ct.region_id = g.region_id AND ct.amount > 0) AS coins_earned
             FROM goals g WHERE g.user_id = $1 AND g.region_id = $2 AND g.status != 'archived' ORDER BY g.created_at DESC`, [req.auth.userId, region.id]),
      query(`SELECT d.id, d.name, d.story_path_number, d.instance_order,
                    dr.status AS run_status, dr.completed_at,
                    ((SELECT COALESCE(SUM(xp.amount),0) FROM xp_transactions xp JOIN dungeon_runs rr ON rr.id = xp.source_id WHERE xp.source_type = 'dungeon' AND rr.user_id = udt.user_id AND rr.dungeon_id = udt.dungeon_id AND xp.region_id = udt.region_id)
                     + (SELECT COALESCE(SUM(xp.amount),0) FROM xp_transactions xp JOIN boss_encounters be ON be.id = xp.source_id WHERE xp.source_type = 'boss' AND be.dungeon_id = udt.dungeon_id AND xp.user_id = udt.user_id AND xp.region_id = udt.region_id))::int AS xp_earned,
                    ((SELECT COALESCE(SUM(ct.amount),0) FROM currency_transactions ct JOIN dungeon_runs rr ON rr.id = ct.source_id WHERE ct.source_type = 'dungeon' AND rr.user_id = udt.user_id AND rr.dungeon_id = udt.dungeon_id AND ct.region_id = udt.region_id AND ct.amount > 0)
                     + (SELECT COALESCE(SUM(ct.amount),0) FROM currency_transactions ct JOIN boss_encounters be ON be.id = ct.source_id WHERE ct.source_type = 'boss' AND be.dungeon_id = udt.dungeon_id AND ct.user_id = udt.user_id AND ct.region_id = udt.region_id AND ct.amount > 0))::int AS coins_earned
             FROM user_dungeon_tasks udt JOIN dungeons d ON d.id = udt.dungeon_id
             LEFT JOIN LATERAL (
               SELECT status, completed_at FROM dungeon_runs
               WHERE user_id = udt.user_id AND dungeon_id = udt.dungeon_id
               ORDER BY started_at DESC LIMIT 1
             ) dr ON TRUE
             WHERE udt.user_id = $1 AND udt.region_id = $2 ORDER BY d.story_path_number, d.instance_order`,
        [req.auth.userId, region.id]),
    ]);
    const { rows: totals } = await query(
      `SELECT
         ((SELECT COALESCE(SUM(amount),0) FROM xp_transactions WHERE user_id=$1 AND region_id=$2 AND amount>0)
          + (SELECT COALESCE(SUM(xp_amount),0) FROM realm_reward_allocations WHERE user_id=$1 AND region_id=$2))::bigint AS xp_earned,
         ((SELECT COALESCE(SUM(amount),0) FROM currency_transactions WHERE user_id=$1 AND region_id=$2 AND amount>0)
          + (SELECT COALESCE(SUM(coins_amount),0) FROM realm_reward_allocations WHERE user_id=$1 AND region_id=$2))::bigint AS coins_earned,
         (SELECT COUNT(*)::int FROM quests WHERE user_id=$1 AND (region_ids @> jsonb_build_array(($2::uuid)::text) OR (jsonb_array_length(region_ids)=0 AND region_id=$2::uuid)) AND is_archived=FALSE) AS quest_count,
         (SELECT COUNT(*)::int FROM quests WHERE user_id=$1 AND (region_ids @> jsonb_build_array(($2::uuid)::text) OR (jsonb_array_length(region_ids)=0 AND region_id=$2::uuid)) AND is_archived=FALSE AND status='completed') AS completed_quest_count,
         (SELECT COUNT(*)::int FROM habits WHERE user_id=$1 AND (region_ids @> jsonb_build_array(($2::uuid)::text) OR (jsonb_array_length(region_ids)=0 AND region_id=$2::uuid)) AND is_active=TRUE) AS habit_count,
         (SELECT COUNT(DISTINCT c.id)::int FROM campaigns c WHERE c.user_id = $1 AND c.status != 'archived' AND (c.region_id = $2 OR EXISTS (SELECT 1 FROM campaign_missions cm WHERE cm.campaign_id = c.id AND cm.region_id = $2))) AS campaign_count,
         (SELECT COUNT(*)::int FROM campaign_missions WHERE user_id = $1 AND region_id = $2) AS campaign_mission_count,
         (SELECT COUNT(*)::int FROM campaign_missions WHERE user_id = $1 AND region_id = $2 AND is_completed) AS completed_campaign_mission_count,
         (SELECT COUNT(*)::int FROM goals WHERE user_id = $1 AND region_id = $2 AND status != 'archived') AS goal_count,
         (SELECT COALESCE(SUM(accumulated_seconds), 0)::bigint FROM activity_sessions WHERE user_id = $1 AND region_id = $2 AND status = 'completed') AS focus_seconds`,
      [req.auth.userId, region.id]
    );
    return ok(res, {
      region,
      stats: totals[0],
      quests: questResult.rows,
      campaigns: campaignResult.rows,
      campaignTasks: campaignTaskResult.rows,
      habits: habitResult.rows,
      goals: goalResult.rows,
      incursions: incursionResult.rows,
    });
  })
);

export default router;
