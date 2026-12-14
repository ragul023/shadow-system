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
    const today = new Date().toISOString().slice(0, 10);
    const { rows } = await query(
      `SELECT h.*, lc.name AS category_name, lc.color_hex AS category_color, wr.name AS realm_name,
              EXISTS(SELECT 1 FROM habit_logs hl WHERE hl.habit_id = h.id AND hl.log_date = $2) AS completed_today
       FROM habits h
       LEFT JOIN life_categories lc ON lc.id = h.category_id
       LEFT JOIN world_regions wr ON wr.id = h.region_id
       WHERE h.user_id = $1 AND h.is_active = TRUE
       ORDER BY h.created_at ASC`,
      [req.auth.userId, today]
    );
    return ok(res, rows);
  })
);

router.post(
  '/',
  validateBody(
    z.object({
      name: z.string().min(2).max(160),
      description: z.string().max(600).optional(),
      categoryId: z.string().uuid().nullable().optional(),
      regionId: z.string().uuid().nullable().optional(),
      frequency: z.enum(['daily', 'weekly']).optional(),
      difficulty: z.enum(['trivial', 'easy', 'normal', 'hard']).optional(),
      statRewards: z.record(z.string(), z.number().min(0).max(1)).optional(),
      reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { name, description, categoryId, regionId: requestedRegionId, frequency, difficulty, statRewards, reminderTime } = req.body;
    const rows = await withTransaction(async (client) => {
      const regionId = await assertOwnedRealm(client, req.auth.userId, requestedRegionId);
      const { rows: createdRows } = await client.query(
        `INSERT INTO habits (user_id, category_id, region_id, name, description, frequency, difficulty, stat_rewards, reminder_time)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [req.auth.userId, categoryId || null, regionId, name, description || '', frequency || 'daily', difficulty || 'easy', JSON.stringify(statRewards || { discipline: 0.6, vitality: 0.4 }), reminderTime || null]
      );
      return createdRows;
    });
    return created(res, rows[0]);
  })
);

router.patch(
  '/:id',
  validateBody(z.object({
    regionId: z.string().uuid().nullable().optional(),
    reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  })),
  asyncHandler(async (req, res) => {
    const { regionId, reminderTime } = req.body;
    if (regionId !== undefined) await assertOwnedRealm({ query }, req.auth.userId, regionId);
    const { rows } = await query(
      `UPDATE habits SET
         region_id = CASE WHEN $3::boolean THEN $4::uuid ELSE region_id END,
         reminder_time = CASE WHEN $5::boolean THEN $6::time ELSE reminder_time END,
         updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.auth.userId, regionId !== undefined, regionId ?? null, reminderTime !== undefined, reminderTime ?? null]
    );
    if (!rows[0]) throw new AppError(404, 'HABIT_NOT_FOUND', 'Habit not found.');
    return ok(res, rows[0]);
  })
);

router.post(
  '/:id/check-in',
  asyncHandler(async (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    const result = await withTransaction(async (client) => {
      const { rows: habitRows } = await client.query(
        'SELECT * FROM habits WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [req.params.id, req.auth.userId]
      );
      const habit = habitRows[0];
      if (!habit) throw new AppError(404, 'HABIT_NOT_FOUND', 'Habit not found.');

      const { rows: existing } = await client.query(
        'SELECT id FROM habit_logs WHERE habit_id = $1 AND log_date = $2',
        [habit.id, today]
      );
      if (existing.length > 0) {
        throw new AppError(409, 'ALREADY_LOGGED_TODAY', 'Habit already logged today.');
      }

      const { rows: yestLog } = await client.query(
        'SELECT id FROM habit_logs WHERE habit_id = $1 AND log_date = $2',
        [habit.id, yesterday]
      );
      const nextStreak = yestLog.length > 0 ? habit.current_streak + 1 : 1;
      const nextLongest = Math.max(habit.longest_streak, nextStreak);

      const xp = habit.difficulty === 'hard' ? 40 : habit.difficulty === 'normal' ? 28 : 18;
      const statDeltas = {};
      for (const [k, w] of Object.entries(habit.stat_rewards || {})) {
        statDeltas[k] = Number((Number(w) * 0.4).toFixed(2));
      }

      await client.query(
        `INSERT INTO habit_logs (user_id, habit_id, log_date, xp_granted) VALUES ($1,$2,$3,$4)`,
        [req.auth.userId, habit.id, today, xp]
      );
      await client.query(
        `UPDATE habits SET current_streak = $2, longest_streak = $3, updated_at = NOW() WHERE id = $1`,
        [habit.id, nextStreak, nextLongest]
      );

      const reward = await grantProgressionRewards(client, {
        userId: req.auth.userId,
        xpAmount: xp,
        goldAmount: 10,
        statDeltas,
        sourceType: 'habit',
        sourceId: habit.id,
        regionId: habit.region_id,
        idempotencyKey: `habit:${habit.id}:${today}`,
        reason: `Habit check-in: ${habit.name}`,
      });
      const achievements = await evaluateAchievements(client, req.auth.userId);
      return { habitId: habit.id, currentStreak: nextStreak, longestStreak: nextLongest, reward, achievements };
    });

    return ok(res, result);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      'UPDATE habits SET is_active = FALSE WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'HABIT_NOT_FOUND', 'Habit not found.');
    return ok(res, { archived: true, id: rows[0].id });
  })
);

export default router;
