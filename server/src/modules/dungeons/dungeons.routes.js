import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';
import { grantProgressionRewards } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';
import { BLEACH_INCURSION_PATHS } from '../../config/bleachIncursionPaths.js';
import { assertOwnedRealm } from '../../services/realmAccess.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: dungeons } = await query(
      `SELECT d.*,
              (SELECT json_agg(ds ORDER BY ds.stage_number ASC)
               FROM dungeon_stages ds WHERE ds.dungeon_id = d.id) AS stages,
              COALESCE(udt.tasks, '[]'::jsonb) AS user_tasks, udt.region_id, wr.name AS realm_name,
              COALESCE(upi.image_path, d.story_path_image) AS path_image
       FROM dungeons d
       LEFT JOIN user_dungeon_tasks udt ON udt.dungeon_id = d.id AND udt.user_id = $1
       LEFT JOIN world_regions wr ON wr.id = udt.region_id
       LEFT JOIN user_dungeon_path_images upi ON upi.path_number = d.story_path_number AND upi.user_id = $1
       WHERE d.story_path_number IS NOT NULL AND (d.user_id IS NULL OR d.user_id = $1)
       ORDER BY d.story_path_number ASC, d.instance_order ASC`,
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

router.patch(
  '/paths/:number/image',
  validateBody(z.object({ imagePath: z.string().min(1).max(300) })),
  asyncHandler(async (req, res) => {
    const pathNumber = Number(req.params.number);
    const path = BLEACH_INCURSION_PATHS.find((entry) => entry.number === pathNumber);
    if (!path) throw new AppError(404, 'PATH_NOT_FOUND', 'Story path not found.');
    const validImage = BLEACH_INCURSION_PATHS.some((entry) => entry.image === req.body.imagePath);
    if (!validImage) throw new AppError(400, 'INVALID_PATH_IMAGE', 'Choose an image from the story path gallery.');
    const { rows } = await query(
      `INSERT INTO user_dungeon_path_images (user_id, path_number, image_path)
       VALUES ($1,$2,$3)
       ON CONFLICT (user_id, path_number) DO UPDATE SET image_path = EXCLUDED.image_path, updated_at = NOW()
       RETURNING path_number, image_path`,
      [req.auth.userId, pathNumber, req.body.imagePath]
    );
    return ok(res, rows[0]);
  })
);

router.patch(
  '/instances/:id/tasks',
  validateBody(z.object({
    tasks: z.array(z.string().trim().min(2).max(500)).length(3),
    regionId: z.string().uuid().nullable().optional(),
  })),
  asyncHandler(async (req, res) => {
    const { rows: owned } = await query(
      'SELECT id FROM dungeons WHERE id = $1 AND story_path_number IS NOT NULL AND (user_id IS NULL OR user_id = $2)',
      [req.params.id, req.auth.userId]
    );
    if (!owned[0]) throw new AppError(404, 'INSTANCE_NOT_FOUND', 'Incursion instance not found.');
    const rows = await withTransaction(async (client) => {
      const regionId = await assertOwnedRealm(client, req.auth.userId, req.body.regionId);
      const { rows: savedRows } = await client.query(
        `INSERT INTO user_dungeon_tasks (user_id, dungeon_id, tasks, region_id)
         VALUES ($1,$2,$3::jsonb,$4)
         ON CONFLICT (user_id, dungeon_id) DO UPDATE
         SET tasks = EXCLUDED.tasks, region_id = EXCLUDED.region_id, updated_at = NOW()
         RETURNING tasks, region_id`,
        [req.auth.userId, req.params.id, JSON.stringify(req.body.tasks), regionId]
      );
      return savedRows;
    });
    return ok(res, { tasks: rows[0].tasks, regionId: rows[0].region_id });
  })
);

router.post(
  '/:id/enter',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const { rows: dRows } = await query(
      'SELECT * FROM dungeons WHERE id = $1 AND story_path_number IS NOT NULL AND (user_id IS NULL OR user_id = $2)',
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
      `SELECT id, deadline_at FROM dungeon_runs WHERE user_id = $1 AND dungeon_id = $2 AND status = 'active'`,
      [userId, dungeon.id]
    );
    if (activeRun[0]?.deadline_at && new Date(activeRun[0].deadline_at).getTime() <= Date.now()) {
      await query("UPDATE dungeon_runs SET status = 'failed' WHERE id = $1", [activeRun[0].id]);
    } else if (activeRun.length > 0) {
      throw new AppError(409, 'RUN_ALREADY_ACTIVE', 'You already have an active run in this dungeon.');
    }

    const deadline = new Date(Date.now() + dungeon.duration_days * 86400000);
    const { rows: realmRows } = await query(
      'SELECT region_id FROM user_dungeon_tasks WHERE user_id = $1 AND dungeon_id = $2',
      [userId, dungeon.id]
    );
    const { rows } = await query(
      `INSERT INTO dungeon_runs (user_id, dungeon_id, deadline_at, region_id) VALUES ($1,$2,$3,$4) RETURNING *`,
      [userId, dungeon.id, deadline, realmRows[0]?.region_id || null]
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
      if (run.deadline_at && new Date(run.deadline_at).getTime() <= Date.now()) {
        await client.query("UPDATE dungeon_runs SET status = 'failed' WHERE id = $1", [run.id]);
        return { expired: true };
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
            regionId: run.region_id,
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
           completed_at = CASE WHEN $5 THEN NOW() ELSE NULL END
         WHERE id = $1 RETURNING *`,
        [run.id, nextStage, nextProgress, status, status === 'completed']
      );

      return { run: updated[0], reward };
    });

    if (result.expired) throw new AppError(409, 'RUN_EXPIRED', 'This incursion expired. You can enter the gate again to start a new run.');

    return ok(res, result);
  })
);

export default router;
