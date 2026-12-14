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
import { assertOwnedRealm } from '../../services/realmAccess.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

const questCreateSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  categoryId: z.string().uuid().nullable().optional(),
  regionId: z.string().uuid().nullable().optional(),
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
    })
    .nullable()
    .optional(),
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
      conditions.push(`q.region_id = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(q.name ILIKE $${params.length} OR q.description ILIKE $${params.length})`);
    }

    const { rows } = await query(
      `SELECT q.*, lc.name AS category_name, lc.color_hex AS category_color, wr.name AS realm_name,
              c.title AS campaign_title, qr.frequency AS recurrence_frequency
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
  '/',
  validateBody(questCreateSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;
    const diff = DIFFICULTY_CONFIG[data.difficulty || 'normal'] || DIFFICULTY_CONFIG.normal;

    const quest = await withTransaction(async (client) => {
      const regionId = await assertOwnedRealm(client, req.auth.userId, data.regionId);
      const { rows } = await client.query(
        `INSERT INTO quests (
           user_id, category_id, region_id, campaign_id, chapter_id, milestone_id, project_id,
           source_type, quest_type, name, description, difficulty, priority,
           status, due_date, reminder_minutes, estimated_minutes, xp_reward, currency_reward, stat_rewards
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'user',$8,$9,$10,$11,$12,'available',$13,$14,$15,$16,$17,$18)
         RETURNING *`,
        [
          req.auth.userId,
          data.categoryId || null,
          regionId,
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
        await client.query(
          `INSERT INTO quest_recurrences (quest_id, frequency, interval_count)
           VALUES ($1,$2,$3)`,
          [q.id, data.recurrence.frequency, data.recurrence.intervalCount || 1]
        );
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
    if (b.regionId !== undefined) await assertOwnedRealm({ query }, req.auth.userId, b.regionId);
    const { rows } = await query(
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
        b.regionId !== undefined,
        b.regionId ?? null,
      ]
    );
    if (!rows[0]) throw new AppError(404, 'QUEST_NOT_FOUND', 'Quest not found.');
    return ok(res, rows[0]);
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
         user_id, category_id, region_id, campaign_id, chapter_id, milestone_id, project_id,
         source_type, quest_type, name, description, difficulty, priority, status,
         estimated_minutes, xp_reward, currency_reward, stat_rewards
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'user',$8,$9,$10,$11,$12,'available',$13,$14,$15,$16)
       RETURNING *`,
      [
        req.auth.userId,
        s.category_id,
        s.region_id,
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
      const todayKey = new Date().toISOString().slice(0, 10);
      const periodKey = recurrence ? `${recurrence.frequency}:${todayKey}` : 'once';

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
        regionId: quest.region_id,
        idempotencyKey: idempKey,
        reason: `Completed quest: ${quest.name}`,
        metadata: calc.explanation,
        incrementQuestCount: true,
      });

      if (progression.duplicate) {
        throw new AppError(409, 'DUPLICATE_REWARD', 'Reward already processed for this mutation.');
      }

      await client.query(
        `INSERT INTO quest_completions (
           user_id, quest_id, completion_period_key, xp_granted, currency_granted,
           stat_deltas, actual_minutes, quality_rating, notes, explanation
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          userId,
          quest.id,
          periodKey,
          calc.xpEarned,
          calc.currencyEarned,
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

      if (recurrence) {
        await client.query(
          `UPDATE quests SET
             status = 'available',
             actual_minutes = COALESCE(actual_minutes, 0) + $2,
             completed_at = NOW(),
             updated_at = NOW()
           WHERE id = $1`,
          [quest.id, actualMinutes || 0]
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
        reward: {
          ...calc,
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
