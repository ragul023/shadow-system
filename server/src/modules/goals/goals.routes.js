import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';
import { grantProgressionRewards } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';
import { assertOwnedRealm } from '../../services/realmAccess.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: goals } = await query(
      `SELECT g.*, lc.name AS category_name, lc.color_hex AS category_color, wr.name AS realm_name
       FROM goals g
       LEFT JOIN life_categories lc ON lc.id = g.category_id
       LEFT JOIN world_regions wr ON wr.id = g.region_id
       WHERE g.user_id = $1 AND g.status != 'archived'
       ORDER BY g.created_at DESC`,
      [req.auth.userId]
    );
    const { rows: milestones } = await query(
      `SELECT * FROM goal_milestones WHERE user_id = $1 ORDER BY sort_order ASC, created_at ASC`,
      [req.auth.userId]
    );
    const byGoal = milestones.reduce((acc, m) => {
      acc[m.goal_id] = acc[m.goal_id] || [];
      acc[m.goal_id].push(m);
      return acc;
    }, {});
    return ok(
      res,
      goals.map((g) => ({ ...g, milestones: byGoal[g.id] || [] }))
    );
  })
);

router.post(
  '/',
  validateBody(
    z.object({
      title: z.string().min(2).max(180),
      description: z.string().max(2000).optional(),
      categoryId: z.string().uuid().nullable().optional(),
      regionId: z.string().uuid().nullable().optional(),
      horizon: z
        .enum(['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'multi_year', 'custom'])
        .optional(),
      targetValue: z.number().positive().optional(),
      unit: z.string().max(32).optional(),
      dueDate: z.string().nullable().optional(),
      dueAt: z.string().datetime({ offset: true }).nullable().optional(),
      reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
      milestones: z
        .array(
          z.object({
            title: z.string().min(2).max(180),
            xpReward: z.number().int().min(50).max(2000).optional(),
            dueAt: z.string().datetime({ offset: true }).nullable().optional(),
            reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
          })
        )
        .optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { title, description, categoryId, regionId: requestedRegionId, horizon, targetValue, unit, dueDate, dueAt, reminderMinutes, milestones } =
      req.body;

    const goal = await withTransaction(async (client) => {
      const regionId = await assertOwnedRealm(client, req.auth.userId, requestedRegionId);
      const { rows } = await client.query(
        `INSERT INTO goals (user_id, category_id, region_id, title, description, horizon, target_value, unit, due_date, due_at, reminder_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          req.auth.userId,
          categoryId || null,
          regionId,
          title,
          description || '',
          horizon || 'quarterly',
          targetValue || 100,
          unit || '%',
          dueDate || null,
          dueAt || null,
          dueAt ? reminderMinutes ?? 10 : null,
        ]
      );
      const g = rows[0];
      const createdMilestones = [];
      for (let i = 0; i < (milestones || []).length; i++) {
        const m = milestones[i];
        const { rows: mRows } = await client.query(
          `INSERT INTO goal_milestones (user_id, goal_id, title, xp_reward, sort_order, due_at, reminder_minutes)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [req.auth.userId, g.id, m.title, m.xpReward || 250, i + 1, m.dueAt || null, m.dueAt ? m.reminderMinutes ?? 10 : null]
        );
        createdMilestones.push(mRows[0]);
      }
      return { ...g, milestones: createdMilestones };
    });

    return created(res, goal);
  })
);

router.patch(
  '/:id',
  validateBody(z.object({ regionId: z.string().uuid().nullable().optional() })),
  asyncHandler(async (req, res) => {
    const { regionId } = req.body;
    if (regionId !== undefined) await assertOwnedRealm({ query }, req.auth.userId, regionId);
    const { rows } = await query(
      `UPDATE goals SET region_id = CASE WHEN $3::boolean THEN $4::uuid ELSE region_id END,
         updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.auth.userId, regionId !== undefined, regionId ?? null]
    );
    if (!rows[0]) throw new AppError(404, 'GOAL_NOT_FOUND', 'Goal not found.');
    return ok(res, rows[0]);
  })
);

router.post(
  '/:goalId/milestones',
  validateBody(
    z.object({
      title: z.string().min(2).max(180),
      description: z.string().max(1000).optional(),
      xpReward: z.number().int().min(50).max(2000).optional(),
      dueDate: z.string().nullable().optional(),
      dueAt: z.string().datetime({ offset: true }).nullable().optional(),
      reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { rows: goalRows } = await query(
      'SELECT id FROM goals WHERE id = $1 AND user_id = $2',
      [req.params.goalId, req.auth.userId]
    );
    if (!goalRows[0]) throw new AppError(404, 'GOAL_NOT_FOUND', 'Goal not found.');

    const { rows } = await query(
      `INSERT INTO goal_milestones (user_id, goal_id, title, description, xp_reward, due_date, due_at, reminder_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        req.auth.userId,
        req.params.goalId,
        req.body.title,
        req.body.description || '',
        req.body.xpReward || 250,
        req.body.dueDate || null,
        req.body.dueAt || null,
        req.body.dueAt ? req.body.reminderMinutes ?? 10 : null,
      ]
    );
    return created(res, rows[0]);
  })
);

router.post(
  '/milestones/:milestoneId/complete',
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT gm.*, g.region_id FROM goal_milestones gm JOIN goals g ON g.id = gm.goal_id
         WHERE gm.id = $1 AND gm.user_id = $2 FOR UPDATE OF gm, g`,
        [req.params.milestoneId, req.auth.userId]
      );
      const m = rows[0];
      if (!m) throw new AppError(404, 'MILESTONE_NOT_FOUND', 'Milestone not found.');
      if (m.is_completed) {
        throw new AppError(409, 'ALREADY_COMPLETED', 'Milestone already completed.');
      }

      await client.query(
        `UPDATE goal_milestones SET is_completed = TRUE, current_value = target_value, completed_at = NOW()
         WHERE id = $1`,
        [m.id]
      );

      // Update parent goal progress automatically
      const { rows: siblingRows } = await client.query(
        'SELECT is_completed FROM goal_milestones WHERE goal_id = $1',
        [m.goal_id]
      );
      const doneCount = siblingRows.filter((s) => s.is_completed).length;
      const pct = siblingRows.length ? Math.round((doneCount / siblingRows.length) * 100) : 100;
      await client.query(
        `UPDATE goals SET
           current_value = LEAST(target_value, ROUND((target_value * $2 / 100.0)::numeric, 2)),
           status = CASE WHEN $2 >= 100 THEN 'completed' ELSE status END,
           completed_at = CASE WHEN $2 >= 100 THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           updated_at = NOW()
         WHERE id = $1`,
        [m.goal_id, pct]
      );

      const reward = await grantProgressionRewards(client, {
        userId: req.auth.userId,
        xpAmount: m.xp_reward || 250,
        goldAmount: Math.floor((m.xp_reward || 250) * 0.4),
        statDeltas: { wisdom: 1.2, discipline: 1.0 },
        sourceType: 'milestone',
        sourceId: m.id,
        regionId: m.region_id,
        idempotencyKey: `milestone:${m.id}`,
        reason: `Milestone achieved: ${m.title}`,
        incrementMilestoneCount: true,
      });

      const achievements = await evaluateAchievements(client, req.auth.userId);
      return { milestoneId: m.id, reward, achievements };
    });

    return ok(res, result);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE goals SET status = 'archived', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'GOAL_NOT_FOUND', 'Goal not found.');
    return ok(res, { archived: true, id: rows[0].id });
  })
);

export default router;
