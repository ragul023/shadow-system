import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { DIFFICULTY_CONFIG } from '../../config/progression.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';
import { buildAdaptiveDailyBoard } from '../../services/adaptiveEngine.js';
import {
  calculateQuestRewards,
  grantProgressionRewards,
} from '../../services/progressionEngine.js';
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

function istWeekday(dateKey) {
  return new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
}

function shiftDateKey(dateKey, offset) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function nextWeekdayDate(dateKey, weekdays, includeToday = true) {
  for (let offset = includeToday ? 0 : 1; offset <= 7; offset += 1) {
    const candidate = shiftDateKey(dateKey, offset);
    if (weekdays.includes(istWeekday(candidate))) return candidate;
  }
  return dateKey;
}

const questCreateSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  regionId: z.string().uuid().nullable().optional(),
  regionIds: z.array(z.string().uuid()).max(50).optional(),
  campaignId: z.string().uuid().nullable().optional(),
  chapterId: z.string().uuid().nullable().optional(),
  milestoneId: z.string().uuid().nullable().optional(),
  projectId: z.string().uuid().nullable().optional(),
  questType: z
    .enum(['daily_main', 'daily_secondary', 'weekly', 'monthly', 'side', 'recovery', 'story'])
    .optional(),
  difficulty: z
    .enum(['trivial', 'easy', 'normal', 'hard', 'epic', 'legendary', 'mythical'])
    .optional(),
  priority: z.number().int().min(1).max(5).optional(),
  dueDate: z.string().nullable().optional(),
  reminderMinutes: z.number().int().min(0).max(10080).nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(600).optional(),
  statRewards: z.record(z.string(), z.number().min(0).max(1)).optional(),
  recurrence: z
    .object({
      frequency: z.enum(['daily', 'weekly', 'monthly', 'custom']),
      intervalCount: z.number().int().min(1).max(90).optional(),
      daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    })
    .nullable()
    .optional(),
});

const habitPlanSchema = z.object({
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
});

const planImportSchema = z.object({
  quests: z.array(questCreateSchema).max(100).default([]),
  habits: z.array(habitPlanSchema).max(100).default([]),
}).refine((plan) => plan.quests.length + plan.habits.length > 0, {
  message: 'Include at least one quest or habit.',
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, campaignId, categoryId, regionId, search, includeArchived } = req.query;
    const conditions = ['q.user_id = $1'];
    const params = [req.auth.userId];

    if (includeArchived !== 'true') {
      conditions.push('q.is_archived = FALSE');
    }
    if (status) {
      params.push(status);
      conditions.push(`q.status = $${params.length}`);
    }
    if (campaignId) {
      params.push(campaignId);
      conditions.push(`q.campaign_id = $${params.length}`);
    }
    if (categoryId) {
      params.push(categoryId);
      conditions.push(`q.category_id = $${params.length}`);
    }
    if (regionId) {
      params.push(regionId);
      conditions.push(`(q.region_ids @> jsonb_build_array(($${params.length}::uuid)::text) OR (jsonb_array_length(q.region_ids)=0 AND q.region_id=$${params.length}::uuid))`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(q.name ILIKE $${params.length} OR q.description ILIKE $${params.length})`);
    }

    const { rows } = await query(
      `SELECT q.*, lc.name AS category_name, lc.color_hex AS category_color, wr.name AS realm_name,
              q.region_ids AS realm_ids,
              COALESCE((SELECT jsonb_agg(wr2.name ORDER BY wr2.name) FROM world_regions wr2
                WHERE wr2.user_id=q.user_id AND (q.region_ids @> jsonb_build_array(wr2.id::text)
                  OR (jsonb_array_length(q.region_ids)=0 AND q.region_id=wr2.id))), '[]'::jsonb) AS realm_names,
              c.title AS campaign_title, qr.frequency AS recurrence_frequency,
              qr.interval_count AS recurrence_interval_count, qr.days_of_week AS recurrence_days_of_week,
              qr.next_due_at AS recurrence_next_due_at
       FROM quests q
       LEFT JOIN life_categories lc ON lc.id = q.category_id
       LEFT JOIN campaigns c ON c.id = q.campaign_id
       LEFT JOIN world_regions wr ON wr.id = q.region_id
       LEFT JOIN quest_recurrences qr ON qr.quest_id = q.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY q.priority ASC, q.due_date ASC NULLS LAST, q.created_at DESC`,
      params
    );
    return ok(res, rows);
  })
);

router.get(
  '/daily-board',
  asyncHandler(async (req, res) => {
    const board = await withTransaction((client) =>
      buildAdaptiveDailyBoard(client, req.auth.userId)
    );
    return ok(res, board);
  })
);

router.post(
  '/import-plan',
  validateBody(planImportSchema),
  asyncHandler(async (req, res) => {
    const { quests: questPlans, habits: habitPlans } = req.body;
    const imported = await withTransaction(async (client) => {
      const createdQuests = [];
      const createdHabits = [];

      for (const item of questPlans) {
        const difficulty = item.difficulty || 'normal';
        const rewards = DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.normal;
        const recurrence = item.recurrence || null;
        const daysOfWeek = [...new Set(recurrence?.daysOfWeek || [])].sort((a, b) => a - b);
        if (recurrence?.frequency === 'weekly' && !daysOfWeek.length) {
          throw new AppError(400, 'WEEKDAYS_REQUIRED', `Choose at least one weekday for weekly quest “${item.name}”.`);
        }
        if (item.categoryId) {
          const { rows } = await client.query('SELECT id FROM life_categories WHERE id=$1 AND user_id=$2', [item.categoryId, req.auth.userId]);
          if (!rows[0]) throw new AppError(400, 'INVALID_CATEGORY', `The category for “${item.name}” is not yours.`);
        }
        if (item.campaignId) {
          const { rows } = await client.query('SELECT id FROM campaigns WHERE id=$1 AND user_id=$2', [item.campaignId, req.auth.userId]);
          if (!rows[0]) throw new AppError(400, 'INVALID_CAMPAIGN', `The campaign for “${item.name}” is not yours.`);
        }
        const regionIds = await resolveOwnedRealmIds(client, req.auth.userId, item.regionIds, item.regionId);
        const { rows } = await client.query(
          `INSERT INTO quests (
             user_id,category_id,region_id,region_ids,campaign_id,source_type,quest_type,name,description,
             difficulty,priority,status,due_date,reminder_minutes,estimated_minutes,xp_reward,currency_reward,stat_rewards
           ) VALUES ($1,$2,$3,$4::jsonb,$5,'user',$6,$7,$8,$9,$10,'available',$11,$12,$13,$14,$15,$16)
           RETURNING id,name`,
          [
            req.auth.userId, item.categoryId || null, regionIds[0] || null, JSON.stringify(regionIds), item.campaignId || null,
            item.questType || 'side', item.name, item.description || '', difficulty, item.priority || 2,
            item.dueDate || null, item.dueDate ? item.reminderMinutes ?? 5 : null, item.estimatedMinutes || 30,
            rewards.xpBase, rewards.currencyBase, JSON.stringify(item.statRewards || { discipline: 0.5, focus: 0.5 }),
          ]
        );
        const createdQuest = rows[0];
        if (recurrence) {
          const { rows: recurrenceRows } = await client.query(
            `INSERT INTO quest_recurrences(quest_id,frequency,interval_count,days_of_week,next_due_at)
             VALUES($1,$2,$3,$4::jsonb,CASE WHEN $2::varchar='custom' THEN COALESCE($5::timestamptz,NOW()) ELSE NULL END)
             RETURNING next_due_at`,
            [createdQuest.id, recurrence.frequency, recurrence.intervalCount || 1, JSON.stringify(daysOfWeek), item.dueDate || null]
          );
          if (recurrence.frequency === 'custom') {
            await client.query('UPDATE quests SET due_date=$2 WHERE id=$1', [createdQuest.id, recurrenceRows[0].next_due_at]);
          }
        }
        createdQuests.push(createdQuest);
      }

      for (const item of habitPlans) {
        if (item.categoryId) {
          const { rows } = await client.query('SELECT id FROM life_categories WHERE id=$1 AND user_id=$2', [item.categoryId, req.auth.userId]);
          if (!rows[0]) throw new AppError(400, 'INVALID_CATEGORY', `The category for “${item.name}” is not yours.`);
        }
        const regionIds = await resolveOwnedRealmIds(client, req.auth.userId, item.regionIds, item.regionId);
        const daysOfWeek = [...new Set(item.daysOfWeek || [])].sort((a, b) => a - b);
        const reminderTimes = [...new Set(item.reminderTimes ?? (item.reminderTime ? [item.reminderTime] : []))];
        const today = istDateKey();
        const nextDueDate = daysOfWeek.length ? nextWeekdayDate(today, daysOfWeek) : today;
        const { rows } = await client.query(
          `INSERT INTO habits (
             user_id,category_id,region_id,region_ids,name,description,frequency,difficulty,stat_rewards,
             reminder_time,reminder_times,rest_days,next_due_date,days_of_week
           ) VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10::time,$11::jsonb,$12,$13::date,$14::jsonb)
           RETURNING id,name`,
          [
            req.auth.userId, item.categoryId || null, regionIds[0] || null, JSON.stringify(regionIds), item.name,
            item.description || '', daysOfWeek.length ? 'weekly' : item.frequency || 'daily', item.difficulty || 'easy',
            JSON.stringify(item.statRewards || { discipline: 0.6, vitality: 0.4 }), reminderTimes[0] || null,
            JSON.stringify(reminderTimes), daysOfWeek.length ? 0 : item.restDays ?? 0, nextDueDate, JSON.stringify(daysOfWeek),
          ]
        );
        createdHabits.push(rows[0]);
      }

      return { quests: createdQuests, habits: createdHabits };
    });

    return created(res, {
      questCount: imported.quests.length,
      habitCount: imported.habits.length,
      quests: imported.quests,
      habits: imported.habits,
      rewardsGranted: false,
    });
  })
);

router.post(
  '/',
  validateBody(questCreateSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;
    const diff = DIFFICULTY_CONFIG[data.difficulty || 'normal'] || DIFFICULTY_CONFIG.normal;

    const quest = await withTransaction(async (client) => {
      const regionIds = await resolveOwnedRealmIds(client, req.auth.userId, data.regionIds, data.regionId);
      const regionId = regionIds[0] || null;
      const { rows } = await client.query(
        `INSERT INTO quests (
           user_id, category_id, region_id, region_ids, campaign_id, chapter_id, milestone_id, project_id,
           source_type, quest_type, name, description, difficulty, priority,
           status, due_date, reminder_minutes, estimated_minutes, xp_reward, currency_reward, stat_rewards
         ) VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,'user',$9,$10,$11,$12,$13,'available',$14,$15,$16,$17,$18,$19)
         RETURNING *`,
        [
          req.auth.userId,
          data.categoryId || null,
          regionId,
          JSON.stringify(regionIds),
          data.campaignId || null,
          data.chapterId || null,
          data.milestoneId || null,
          data.projectId || null,
          data.questType || 'side',
          data.name,
          data.description || '',
          data.difficulty || 'normal',
          data.priority || 2,
          data.dueDate || null,
          data.dueDate ? data.reminderMinutes ?? 5 : null,
          data.estimatedMinutes || 30,
          diff.xpBase,
          diff.currencyBase,
          JSON.stringify(data.statRewards || { discipline: 0.5, focus: 0.5 }),
        ]
      );
      const q = rows[0];
      if (data.recurrence) {
        const daysOfWeek = [...new Set(data.recurrence.daysOfWeek || [])].sort((a, b) => a - b);
        const { rows: recurrenceRows } = await client.query(
          `INSERT INTO quest_recurrences (quest_id, frequency, interval_count, days_of_week, next_due_at)
           VALUES ($1,$2,$3,$4::jsonb,CASE WHEN $2::varchar='custom' THEN COALESCE($5::timestamptz,NOW()) ELSE NULL END)
           RETURNING next_due_at`,
          [q.id, data.recurrence.frequency, data.recurrence.intervalCount || 1, JSON.stringify(daysOfWeek), data.dueDate || null]
        );
        if (data.recurrence.frequency === 'custom') {
          await client.query('UPDATE quests SET due_date=$2 WHERE id=$1', [q.id, recurrenceRows[0].next_due_at]);
        }
      }
      return q;
    });

    return created(res, quest);
  })
);

router.patch(
  '/:id',
  validateBody(
    questCreateSchema.partial().extend({
      status: z
        .enum([
          'locked',
          'available',
          'active',
          'in_progress',
          'paused',
          'failed',
          'recovery_required',
          'archived',
        ])
        .optional(),
      progressPct: z.number().min(0).max(100).optional(),
      actualMinutes: z.number().int().min(0).max(2000).optional(),
      completionNotes: z.string().max(2000).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const updated = await withTransaction(async (client) => {
      const regionIds = b.regionIds !== undefined || b.regionId !== undefined
        ? await resolveOwnedRealmIds(client, req.auth.userId, b.regionIds, b.regionId)
        : undefined;
      const { rows } = await client.query(
        `UPDATE quests SET
         name = COALESCE($3, name),
         description = COALESCE($4, description),
         category_id = COALESCE($5, category_id),
         region_id = CASE WHEN $15::boolean THEN $16::uuid ELSE region_id END,
         difficulty = COALESCE($6, difficulty),
         priority = COALESCE($7, priority),
         status = COALESCE($8, status),
         due_date = COALESCE($9, due_date),
         estimated_minutes = COALESCE($10, estimated_minutes),
         actual_minutes = COALESCE($11, actual_minutes),
         progress_pct = COALESCE($12, progress_pct),
         stat_rewards = COALESCE($13, stat_rewards),
         completion_notes = COALESCE($14, completion_notes),
         updated_at = NOW()
       WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [
          req.params.id,
          req.auth.userId,
          b.name ?? null,
          b.description ?? null,
          b.categoryId ?? null,
          b.difficulty ?? null,
          b.priority ?? null,
          b.status ?? null,
          b.dueDate ?? null,
          b.estimatedMinutes ?? null,
          b.actualMinutes ?? null,
          b.progressPct ?? null,
          b.statRewards ? JSON.stringify(b.statRewards) : null,
          b.completionNotes ?? null,
          regionIds !== undefined,
          regionIds?.[0] ?? null,
        ]
      );
      if (!rows[0]) throw new AppError(404, 'QUEST_NOT_FOUND', 'Quest not found.');

      if (regionIds !== undefined) {
        await client.query('UPDATE quests SET region_ids=$2::jsonb WHERE id=$1', [req.params.id, JSON.stringify(regionIds)]);
        rows[0].region_ids = regionIds;
        rows[0].region_id = regionIds[0] || null;
      }

      if (b.recurrence !== undefined) {
        if (b.recurrence === null) {
          await client.query('DELETE FROM quest_recurrences WHERE quest_id=$1', [req.params.id]);
        } else {
          const daysOfWeek = [...new Set(b.recurrence.daysOfWeek || [])].sort((a, b) => a - b);
          if (b.recurrence.frequency === 'weekly' && daysOfWeek.length === 0) {
            throw new AppError(400, 'WEEKDAYS_REQUIRED', 'Choose at least one weekday for a weekly quest.');
          }
          await client.query(
            `INSERT INTO quest_recurrences(quest_id,frequency,interval_count,days_of_week,next_due_at)
             VALUES($1,$2,$3,$4::jsonb,CASE WHEN $2::varchar='custom' THEN COALESCE($5::timestamptz,NOW()) ELSE NULL END)
             ON CONFLICT(quest_id) DO UPDATE SET frequency=EXCLUDED.frequency,
               interval_count=EXCLUDED.interval_count,days_of_week=EXCLUDED.days_of_week,
               next_due_at=COALESCE(EXCLUDED.next_due_at,quest_recurrences.next_due_at),active=TRUE`,
            [req.params.id, b.recurrence.frequency, b.recurrence.intervalCount || 1, JSON.stringify(daysOfWeek), b.dueDate || null]
          );
        }
      }
      return rows[0];
    });
    return ok(res, updated);
  })
);

router.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    const { rows: srcRows } = await query(
      'SELECT * FROM quests WHERE id = $1 AND user_id = $2',
      [req.params.id, req.auth.userId]
    );
    const s = srcRows[0];
    if (!s) throw new AppError(404, 'QUEST_NOT_FOUND', 'Quest not found.');

    const { rows } = await query(
      `INSERT INTO quests (
         user_id, category_id, region_id, region_ids, campaign_id, chapter_id, milestone_id, project_id,
         source_type, quest_type, name, description, difficulty, priority, status,
         estimated_minutes, xp_reward, currency_reward, stat_rewards
       ) VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,'user',$9,$10,$11,$12,$13,'available',$14,$15,$16,$17)
       RETURNING *`,
      [
        req.auth.userId,
        s.category_id,
        s.region_id,
        JSON.stringify(s.region_ids || (s.region_id ? [s.region_id] : [])),
        s.campaign_id,
        s.chapter_id,
        s.milestone_id,
        s.project_id,
        s.quest_type,
        `${s.name} (Copy)`,
        s.description,
        s.difficulty,
        s.priority,
        s.estimated_minutes,
        s.xp_reward,
        s.currency_reward,
        JSON.stringify(s.stat_rewards),
      ]
    );
    return created(res, rows[0]);
  })
);

router.post(
  '/:id/complete',
  validateBody(
    z.object({
      actualMinutes: z.number().int().min(0).max(1440).optional(),
      qualityRating: z.number().int().min(1).max(5).optional(),
      notes: z.string().max(2000).optional(),
      clientMutationId: z.string().max(128).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { actualMinutes = 0, qualityRating = 3, notes = '', clientMutationId } = req.body;
    const userId = req.auth.userId;

    const result = await withTransaction(async (client) => {
      const { rows: qRows } = await client.query(
        'SELECT * FROM quests WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [req.params.id, userId]
      );
      const quest = qRows[0];
      if (!quest) throw new AppError(404, 'QUEST_NOT_FOUND', 'Quest not found.');

      const { rows: recRows } = await client.query(
        'SELECT * FROM quest_recurrences WHERE quest_id = $1',
        [quest.id]
      );
      const recurrence = recRows[0];
      const todayKey = istDateKey();
      let periodKey = recurrence ? `${recurrence.frequency}:${todayKey}` : 'once';
      const scheduledWeekdays = Array.isArray(recurrence?.days_of_week)
        ? recurrence.days_of_week.map(Number)
        : [];
      if (recurrence?.frequency === 'weekly' && scheduledWeekdays.length
        && !scheduledWeekdays.includes(istWeekday(todayKey))) {
        throw new AppError(409, 'QUEST_NOT_SCHEDULED_TODAY', 'This quest is not scheduled for today.');
      }
      if (recurrence?.frequency === 'custom' && recurrence.next_due_at) {
        const { rows: dueRows } = await client.query(
          `SELECT TO_CHAR(next_due_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS due_day,
                  (next_due_at AT TIME ZONE 'Asia/Kolkata')::date <=
                  (NOW() AT TIME ZONE 'Asia/Kolkata')::date AS is_due
           FROM quest_recurrences WHERE quest_id=$1`,
          [quest.id]
        );
        if (!dueRows[0]?.is_due) {
          throw new AppError(409, 'QUEST_NOT_DUE', 'This scheduled quest is not due yet. It will appear on its next scheduled day.');
        }
        periodKey = `custom:${dueRows[0].due_day}`;
      }

      if (!recurrence && quest.status === 'completed') {
        throw new AppError(409, 'ALREADY_COMPLETED', 'Quest has already been completed.');
      }

      const { rows: existingComp } = await client.query(
        'SELECT id FROM quest_completions WHERE quest_id = $1 AND completion_period_key = $2',
        [quest.id, periodKey]
      );
      if (existingComp.length > 0) {
        throw new AppError(
          409,
          'DUPLICATE_PERIOD_COMPLETION',
          'This recurring quest was already completed in the current period.'
        );
      }

      const { rows: hunterRows } = await client.query(
        `SELECT hp.id, hp.current_streak, hs.*
         FROM hunter_profiles hp
         JOIN hunter_stats hs ON hs.hunter_id = hp.id
         WHERE hp.user_id = $1`,
        [userId]
      );
      const h = hunterRows[0];

      const { rows: dailyAgg } = await client.query(
        `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(amount), 0)::int AS xp_sum
         FROM xp_transactions
         WHERE user_id = $1 AND source_type = 'quest' AND created_at >= DATE_TRUNC('day', NOW())`,
        [userId]
      );

      const calc = calculateQuestRewards({
        difficulty: quest.difficulty,
        estimatedMinutes: quest.estimated_minutes,
        actualMinutes: actualMinutes || quest.actual_minutes || 0,
        qualityRating,
        streakDays: h.current_streak || 0,
        dailyCompletedCount: dailyAgg[0]?.cnt || 0,
        dailyXpSoFar: dailyAgg[0]?.xp_sum || 0,
        statWeights: quest.stat_rewards,
        currentStats: h,
      });

      const idempKey = clientMutationId
        ? `sync:${clientMutationId}`
        : `quest:${quest.id}:${periodKey}`;

      const progression = await grantProgressionRewards(client, {
        userId,
        xpAmount: calc.xpEarned,
        goldAmount: calc.currencyEarned,
        statDeltas: calc.statDeltas,
        sourceType: 'quest',
        sourceId: quest.id,
        regionId: null,
        idempotencyKey: idempKey,
        reason: `Completed quest: ${quest.name}`,
        metadata: calc.explanation,
        incrementQuestCount: true,
      });

      if (progression.duplicate) {
        throw new AppError(409, 'DUPLICATE_REWARD', 'Reward already processed for this mutation.');
      }

      const rewardRegionIds = Array.isArray(quest.region_ids) && quest.region_ids.length
        ? quest.region_ids
        : (quest.region_id ? [quest.region_id] : []);
      const realmAllocations = await allocateRewardAcrossRealms(client, {
        userId,
        idempotencyKey: idempKey,
        sourceType: 'quest',
        sourceId: quest.id,
        regionIds: rewardRegionIds,
        xpAmount: progression.xpEarned,
        coinsAmount: progression.goldEarned,
      });

      await client.query(
        `INSERT INTO quest_completions (
           user_id, quest_id, completion_period_key, xp_granted, currency_granted,
           stat_deltas, actual_minutes, quality_rating, notes, explanation
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          userId,
          quest.id,
          periodKey,
          progression.xpEarned,
          progression.goldEarned,
          JSON.stringify(calc.statDeltas),
          actualMinutes || quest.actual_minutes || 0,
          qualityRating,
          notes,
          JSON.stringify(calc.explanation),
        ]
      );

      await client.query(
        `INSERT INTO quest_progress_history (user_id, quest_id, previous_status, new_status, previous_pct, new_pct, note)
         VALUES ($1,$2,$3,$4,$5,100,$6)`,
        [
          userId,
          quest.id,
          quest.status,
          recurrence ? 'available' : 'completed',
          quest.progress_pct,
          notes || 'Completed',
        ]
      );

      let nextDueAt = null;
      if (recurrence?.frequency === 'custom') {
        const { rows: nextDueRows } = await client.query(
          `UPDATE quest_recurrences
           SET next_due_at = next_due_at + make_interval(days => (interval_count + 1) * GREATEST(
             1,
             FLOOR(EXTRACT(EPOCH FROM (NOW() - next_due_at)) / ((interval_count + 1) * 86400))::integer + 1
           ))
           WHERE quest_id=$1
           RETURNING next_due_at`,
          [quest.id]
        );
        nextDueAt = nextDueRows[0]?.next_due_at || null;
      }

      if (recurrence) {
        await client.query(
          `UPDATE quests SET
             status = 'available',
             due_date = COALESCE($3, due_date),
             actual_minutes = COALESCE(actual_minutes, 0) + $2,
             completed_at = NOW(),
             updated_at = NOW()
           WHERE id = $1`,
          [quest.id, actualMinutes || 0, nextDueAt]
        );
      } else {
        await client.query(
          `UPDATE quests SET
             status = 'completed',
             progress_pct = 100,
             actual_minutes = COALESCE(actual_minutes, 0) + $2,
             completion_notes = COALESCE(NULLIF($3, ''), completion_notes),
             completed_at = NOW(),
             updated_at = NOW()
           WHERE id = $1`,
          [quest.id, actualMinutes || 0, notes]
        );
      }

      const achievements = await evaluateAchievements(client, userId);

      return {
        questId: quest.id,
        recurring: Boolean(recurrence),
        realmAllocations,
        reward: {
          ...calc,
          xpEarned: progression.xpEarned,
          currencyEarned: progression.goldEarned,
          rewardMultiplier: progression.rewardMultiplier,
          levelState: progression.levelState,
          rankedUp: progression.rankedUp,
          newRank: progression.newRank,
          overallPower: progression.overallPower,
        },
        achievements,
      };
    });

    return ok(res, result);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE quests SET is_archived = TRUE, status = 'archived', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'QUEST_NOT_FOUND', 'Quest not found.');
    return ok(res, { deleted: true, id: rows[0].id });
  })
);

export default router;
