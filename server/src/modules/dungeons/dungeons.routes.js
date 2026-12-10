import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';
import { grantProgressionRewards } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: dungeons } = await query(
      `SELECT d.*,
              (SELECT json_agg(ds ORDER BY ds.stage_number ASC)
               FROM dungeon_stages ds WHERE ds.dungeon_id = d.id) AS stages
       FROM dungeons d
       WHERE d.user_id IS NULL OR d.user_id = $1
       ORDER BY d.required_rank_order ASC, d.created_at ASC`,
      [req.auth.userId]
    );
    const { rows: runs } = await query(
      `SELECT dr.*, d.name AS dungeon_name, d.environment_theme, d.difficulty
       FROM dungeon_runs dr
       JOIN dungeons d ON d.id = dr.dungeon_id
       WHERE dr.user_id = $1
       ORDER BY dr.started_at DESC`,
      [req.auth.userId]
    );
    return ok(res, { dungeons, runs });
  })
);

router.post(
  '/:id/enter',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const { rows: dRows } = await query(
      'SELECT * FROM dungeons WHERE id = $1 AND (user_id IS NULL OR user_id = $2)',
      [req.params.id, userId]
    );
    const dungeon = dRows[0];
    if (!dungeon) throw new AppError(404, 'DUNGEON_NOT_FOUND', 'Dungeon not found.');

    const { rows: hunterRows } = await query(
      `SELECT hr.tier_order FROM hunter_profiles hp
       LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
       WHERE hp.user_id = $1`,
      [userId]
    );
    const rankOrder = hunterRows[0]?.tier_order || 1;
    if (rankOrder < dungeon.required_rank_order) {
      throw new AppError(403, 'RANK_TOO_LOW', 'Your Hunter rank is not high enough for this gate.');
    }

    const { rows: activeRun } = await query(
      `SELECT id FROM dungeon_runs WHERE user_id = $1 AND dungeon_id = $2 AND status = 'active'`,
      [userId, dungeon.id]
    );
    if (activeRun.length > 0) {
      throw new AppError(409, 'RUN_ALREADY_ACTIVE', 'You already have an active run in this dungeon.');
    }

    const deadline = new Date(Date.now() + dungeon.duration_days * 86400000);
    const { rows } = await query(
      `INSERT INTO dungeon_runs (user_id, dungeon_id, deadline_at) VALUES ($1,$2,$3) RETURNING *`,
      [userId, dungeon.id, deadline]
    );
    return created(res, rows[0]);
  })
);

router.post(
  '/runs/:runId/advance',
  validateBody(z.object({ increment: z.number().int().min(1).max(50).optional() })),
  asyncHandler(async (req, res) => {
    const increment = req.body.increment || 1;
    const result = await withTransaction(async (client) => {
      const { rows: runRows } = await client.query(
        `SELECT dr.*, d.name AS dungeon_name, d.xp_reward, d.currency_reward
         FROM dungeon_runs dr
         JOIN dungeons d ON d.id = dr.dungeon_id
         WHERE dr.id = $1 AND dr.user_id = $2 FOR UPDATE OF dr`,
        [req.params.runId, req.auth.userId]
      );
      const run = runRows[0];
      if (!run || run.status !== 'active') {
        throw new AppError(404, 'RUN_NOT_ACTIVE', 'Active dungeon run not found.');
      }

      const { rows: stages } = await client.query(
        'SELECT * FROM dungeon_stages WHERE dungeon_id = $1 ORDER BY stage_number ASC',
        [run.dungeon_id]
      );
      const currentStageObj = stages.find((s) => s.stage_number === run.current_stage);
      if (!currentStageObj) throw new AppError(400, 'INVALID_STAGE', 'Dungeon stage missing.');

      let nextProgress = run.stage_progress + increment;
      let nextStage = run.current_stage;
      let status = 'active';
      let reward = null;

      if (nextProgress >= currentStageObj.target_count) {
        if (nextStage < stages.length) {
          nextStage += 1;
          nextProgress = 0;
        } else {
          status = 'completed';
          nextProgress = currentStageObj.target_count;
          reward = await grantProgressionRewards(client, {
            userId: req.auth.userId,
            xpAmount: run.xp_reward,
            goldAmount: run.currency_reward,
            statDeltas: { discipline: 1.5, focus: 1.2, wisdom: 1.0 },
            sourceType: 'dungeon',
            sourceId: run.id,
            idempotencyKey: `dungeon_run:${run.id}`,
            reason: `Cleared dungeon: ${run.dungeon_name}`,
            incrementMilestoneCount: true,
          });
          await evaluateAchievements(client, req.auth.userId);
        }
      }

      const { rows: updated } = await client.query(
        `UPDATE dungeon_runs SET
           current_stage = $2,
           stage_progress = $3,
           status = $4,
           completed_at = CASE WHEN $4 = 'completed' THEN NOW() ELSE NULL END
         WHERE id = $1 RETURNING *`,
        [run.id, nextStage, nextProgress, status]
      );

      return { run: updated[0], reward };
    });

    return ok(res, result);
  })
);

export default router;
