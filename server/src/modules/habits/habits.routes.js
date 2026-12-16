import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';
import { grantProgressionRewards } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';
import { resolveOwnedRealmIds, allocateRewardAcrossRealms } from '../../services/realmRewards.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

function istDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value));
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

function shiftDateKey(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekdayForDateKey(dateKey) {
  return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}

function nextScheduledDate(dateKey, daysOfWeek, includeToday = false) {
  const startOffset = includeToday ? 0 : 1;
  for (let offset = startOffset; offset <= 7; offset += 1) {
    const candidate = shiftDateKey(dateKey, offset);
    if (daysOfWeek.includes(weekdayForDateKey(candidate))) return candidate;
  }
  return dateKey;
}

function previousScheduledDate(dateKey, daysOfWeek) {
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = shiftDateKey(dateKey, -offset);
    if (daysOfWeek.includes(weekdayForDateKey(candidate))) return candidate;
  }
  return shiftDateKey(dateKey, -7);
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const today = istDateKey();
    const { rows } = await query(
      `SELECT h.*, lc.name AS category_name, lc.color_hex AS category_color, wr.name AS realm_name,
              h.region_ids AS realm_ids,
              COALESCE((SELECT jsonb_agg(wr2.name ORDER BY wr2.name) FROM world_regions wr2
                WHERE wr2.user_id=h.user_id AND (h.region_ids @> jsonb_build_array(wr2.id::text)
                  OR (jsonb_array_length(h.region_ids)=0 AND h.region_id=wr2.id))), '[]'::jsonb) AS realm_names,
              EXISTS(SELECT 1 FROM habit_logs hl WHERE hl.habit_id = h.id AND hl.log_date = $2) AS completed_today,
              ((jsonb_array_length(h.days_of_week) > 0 AND h.days_of_week @> jsonb_build_array(EXTRACT(DOW FROM $2::date)::integer))
                OR (jsonb_array_length(h.days_of_week) = 0 AND h.next_due_date <= $2::date) OR EXISTS(
                SELECT 1 FROM habit_logs hl WHERE hl.habit_id = h.id AND hl.log_date = $2
              )) AS is_due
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
      regionIds: z.array(z.string().uuid()).max(50).optional(),
      frequency: z.enum(['daily', 'weekly']).optional(),
      difficulty: z.enum(['trivial', 'easy', 'normal', 'hard']).optional(),
      statRewards: z.record(z.string(), z.number().min(0).max(1)).optional(),
      restDays: z.number().int().min(0).max(90).optional(),
      reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      reminderTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(10).optional(),
      daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { name, description, categoryId, regionId, regionIds: requestedRegionIds, frequency, difficulty, statRewards, restDays } = req.body;
    const reminderTimes = [...new Set(req.body.reminderTimes ?? (req.body.reminderTime ? [req.body.reminderTime] : []))];
    const daysOfWeek = [...new Set(req.body.daysOfWeek || [])].sort((a, b) => a - b);
    const rows = await withTransaction(async (client) => {
      const regionIds = await resolveOwnedRealmIds(client, req.auth.userId, requestedRegionIds, regionId);
      const primaryRegionId = regionIds[0] || null;
      const today = istDateKey();
      const nextDueDate = daysOfWeek.length ? nextScheduledDate(today, daysOfWeek, true) : today;
      const { rows: createdRows } = await client.query(
        `INSERT INTO habits (user_id, category_id, region_id, region_ids, name, description, frequency, difficulty, stat_rewards, reminder_time, reminder_times, rest_days, next_due_date, days_of_week)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10::time,$11::jsonb,$12,$13::date,$14::jsonb) RETURNING *`,
        [req.auth.userId, categoryId || null, primaryRegionId, JSON.stringify(regionIds), name, description || '', daysOfWeek.length ? 'weekly' : frequency || 'daily', difficulty || 'easy', JSON.stringify(statRewards || { discipline: 0.6, vitality: 0.4 }), reminderTimes[0] || null, JSON.stringify(reminderTimes), daysOfWeek.length ? 0 : restDays ?? 0, nextDueDate, JSON.stringify(daysOfWeek)]
      );
      return createdRows;
    });
    return created(res, rows[0]);
  })
);

router.patch(
  '/:id',
  validateBody(z.object({
    name: z.string().min(2).max(160).optional(),
    description: z.string().max(600).optional(),
    regionId: z.string().uuid().nullable().optional(),
    regionIds: z.array(z.string().uuid()).max(50).optional(),
    reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
    reminderTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(10).optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  })),
  asyncHandler(async (req, res) => {
    const { name, description, regionId, regionIds: requestedRegionIds } = req.body;
    const reminderTimesChanged = req.body.reminderTimes !== undefined || req.body.reminderTime !== undefined;
    const reminderTimes = reminderTimesChanged
      ? [...new Set(req.body.reminderTimes ?? (req.body.reminderTime ? [req.body.reminderTime] : []))]
      : undefined;
    const daysOfWeek = req.body.daysOfWeek === undefined ? undefined : [...new Set(req.body.daysOfWeek)].sort((a, b) => a - b);
    const regionIds = requestedRegionIds !== undefined || regionId !== undefined
      ? await resolveOwnedRealmIds({ query }, req.auth.userId, requestedRegionIds, regionId)
      : undefined;
    const { rows } = await query(
      `UPDATE habits SET
         region_id = CASE WHEN $3::boolean THEN $4::uuid ELSE region_id END,
         reminder_time = CASE WHEN $5::boolean THEN $6::time ELSE reminder_time END,
         days_of_week = CASE WHEN $7::boolean THEN $8::jsonb ELSE days_of_week END,
         frequency = CASE WHEN $7::boolean THEN CASE WHEN jsonb_array_length($8::jsonb) > 0 THEN 'weekly' ELSE 'daily' END ELSE frequency END,
         rest_days = CASE WHEN $7::boolean AND jsonb_array_length($8::jsonb) > 0 THEN 0 ELSE rest_days END,
         next_due_date = CASE WHEN $7::boolean THEN $9::date ELSE next_due_date END,
         name = COALESCE($10, name),
         description = COALESCE($11, description),
         reminder_times = CASE WHEN $12::boolean THEN $13::jsonb ELSE reminder_times END,
         region_ids = CASE WHEN $14::boolean THEN $15::jsonb ELSE region_ids END,
         updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.auth.userId, regionIds !== undefined, regionIds?.[0] || null, reminderTimesChanged, reminderTimes?.[0] || null,
        daysOfWeek !== undefined, JSON.stringify(daysOfWeek || []), daysOfWeek?.length ? nextScheduledDate(istDateKey(), daysOfWeek, true) : istDateKey(),
        name ?? null, description ?? null, reminderTimesChanged, JSON.stringify(reminderTimes || []), regionIds !== undefined, JSON.stringify(regionIds || [])]
    );
    if (!rows[0]) throw new AppError(404, 'HABIT_NOT_FOUND', 'Habit not found.');
    return ok(res, rows[0]);
  })
);

router.post(
  '/:id/check-in',
  asyncHandler(async (req, res) => {
    const today = istDateKey();

    const result = await withTransaction(async (client) => {
      const { rows: habitRows } = await client.query(
        'SELECT * FROM habits WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [req.params.id, req.auth.userId]
      );
      const habit = habitRows[0];
      if (!habit) throw new AppError(404, 'HABIT_NOT_FOUND', 'Habit not found.');
      const daysOfWeek = Array.isArray(habit.days_of_week) ? habit.days_of_week.map(Number) : [];
      if (daysOfWeek.length && !daysOfWeek.includes(weekdayForDateKey(today))) {
        throw new AppError(409, 'HABIT_NOT_DUE', 'This habit is scheduled for different weekdays.');
      }
      if (!daysOfWeek.length && habit.next_due_date > today) {
        throw new AppError(409, 'HABIT_NOT_DUE', 'This habit is resting until its next scheduled day.');
      }

      const { rows: existing } = await client.query(
        'SELECT id FROM habit_logs WHERE habit_id = $1 AND log_date = $2',
        [habit.id, today]
      );
      if (existing.length > 0) {
        throw new AppError(409, 'ALREADY_LOGGED_TODAY', 'Habit already logged today.');
      }

      const previousScheduledDay = daysOfWeek.length
        ? previousScheduledDate(today, daysOfWeek)
        : shiftDateKey(today, -(Number(habit.rest_days || 0) + 1));
      const { rows: yestLog } = await client.query(
        'SELECT id FROM habit_logs WHERE habit_id = $1 AND log_date = $2',
        [habit.id, previousScheduledDay]
      );
      const nextStreak = yestLog.length > 0 ? habit.current_streak + 1 : 1;
      const nextLongest = Math.max(habit.longest_streak, nextStreak);

      const xp = habit.difficulty === 'hard' ? 40 : habit.difficulty === 'normal' ? 28 : 18;
      const statDeltas = {};
      for (const [k, w] of Object.entries(habit.stat_rewards || {})) {
        statDeltas[k] = Number((Number(w) * 0.4).toFixed(2));
      }

      await client.query(
        `UPDATE habits SET current_streak = $2, longest_streak = $3, next_due_date = $4, updated_at = NOW() WHERE id = $1`,
        [habit.id, nextStreak, nextLongest, daysOfWeek.length
          ? nextScheduledDate(today, daysOfWeek)
          : shiftDateKey(today, Number(habit.rest_days || 0) + 1)]
      );

      const idempotencyKey = `habit:${habit.id}:${today}`;
      const reward = await grantProgressionRewards(client, {
        userId: req.auth.userId,
        xpAmount: xp,
        goldAmount: 10,
        statDeltas,
        sourceType: 'habit',
        sourceId: habit.id,
        regionId: null,
        idempotencyKey,
        reason: `Habit check-in: ${habit.name}`,
      });
      await client.query(
        'INSERT INTO habit_logs (user_id, habit_id, log_date, xp_granted) VALUES ($1,$2,$3,$4)',
        [req.auth.userId, habit.id, today, reward.xpEarned]
      );
      const realmAllocations = await allocateRewardAcrossRealms(client, {
        userId: req.auth.userId,
        idempotencyKey,
        sourceType: 'habit',
        sourceId: habit.id,
        regionIds: Array.isArray(habit.region_ids) && habit.region_ids.length
          ? habit.region_ids
          : (habit.region_id ? [habit.region_id] : []),
        xpAmount: reward.xpEarned,
        coinsAmount: reward.goldEarned,
      });
      const achievements = await evaluateAchievements(client, req.auth.userId);
      return { habitId: habit.id, currentStreak: nextStreak, longestStreak: nextLongest, reward, realmAllocations, achievements };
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
