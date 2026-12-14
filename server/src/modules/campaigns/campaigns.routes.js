import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';
import { assertOwnedRealm } from '../../services/realmAccess.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

const missionSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  regionId: z.string().uuid().nullable().optional(),
});

const chapterSchema = z.object({
  title: z.string().min(2).max(180),
  description: z.string().max(600).optional(),
  completionCondition: z.string().max(300).optional(),
  durationHours: z.number().int().min(1).max(8760).optional(),
  missions: z.array(missionSchema).min(1).max(30),
});

const getOwnedChapter = async (client, chapterId, userId, lock = false) => {
  const { rows } = await client.query(
    `SELECT * FROM campaign_chapters WHERE id = $1 AND user_id = $2${lock ? ' FOR UPDATE' : ''}`,
    [chapterId, userId]
  );
  const chapter = rows[0];
  if (!chapter) throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Chapter not found.');
  return chapter;
};

const operationExpired = (chapter) => chapter.operation_started_at
  && Date.now() > new Date(chapter.operation_started_at).getTime() + Number(chapter.operation_duration_hours) * 60 * 60 * 1000;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: campaigns } = await query(
      `SELECT c.*, lc.name AS category_name, lc.color_hex AS category_color, wr.name AS realm_name,
              g.title AS goal_title
       FROM campaigns c
       LEFT JOIN life_categories lc ON lc.id = c.category_id
       LEFT JOIN world_regions wr ON wr.id = c.region_id
       LEFT JOIN goals g ON g.id = c.goal_id
       WHERE c.user_id = $1 AND c.status != 'archived'
       ORDER BY c.created_at DESC`,
      [req.auth.userId]
    );
    const [{ rows: chapters }, { rows: missions }] = await Promise.all([
      query('SELECT * FROM campaign_chapters WHERE user_id = $1 ORDER BY chapter_number ASC', [req.auth.userId]),
      query('SELECT * FROM campaign_missions WHERE user_id = $1 ORDER BY sort_order ASC, created_at ASC', [req.auth.userId]),
    ]);
    const missionsByChapter = missions.reduce((acc, mission) => {
      (acc[mission.chapter_id] ||= []).push(mission);
      return acc;
    }, {});
    const chaptersByCampaign = chapters.reduce((acc, chapter) => {
      const missionList = missionsByChapter[chapter.id] || [];
      const expiresAt = chapter.operation_started_at
        ? new Date(new Date(chapter.operation_started_at).getTime() + Number(chapter.operation_duration_hours) * 3600000)
        : null;
      const decorated = {
        ...chapter,
        missions: missionList,
        mission_count: missionList.length,
        completed_mission_count: missionList.filter((mission) => mission.is_completed).length,
        operation_expires_at: expiresAt?.toISOString() || null,
        operation_expired: Boolean(expiresAt && expiresAt.getTime() < Date.now() && chapter.status === 'in_progress'),
      };
      (acc[chapter.campaign_id] ||= []).push(decorated);
      return acc;
    }, {});
    return ok(res, campaigns.map((campaign) => ({
      ...campaign,
      chapters: chaptersByCampaign[campaign.id] || [],
    })));
  })
);

router.post(
  '/',
  validateBody(z.object({
    title: z.string().min(2).max(180),
    description: z.string().max(2000).optional(),
    storyEnabled: z.boolean().optional(),
    goalId: z.string().uuid().nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    regionId: z.string().uuid().nullable().optional(),
    difficulty: z.enum(['normal', 'hard', 'epic', 'legendary', 'mythical']).optional(),
    chapters: z.array(chapterSchema).min(1).max(20),
  })),
  asyncHandler(async (req, res) => {
    const { title, description, storyEnabled, goalId, categoryId, regionId: requestedRegionId, difficulty, chapters } = req.body;
    const campaign = await withTransaction(async (client) => {
      const regionId = await assertOwnedRealm(client, req.auth.userId, requestedRegionId);
      const { rows } = await client.query(
        `INSERT INTO campaigns (user_id, goal_id, category_id, region_id, title, description, difficulty, story_enabled)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [req.auth.userId, goalId || null, categoryId || null, regionId, title, description || '', difficulty || 'hard', storyEnabled ?? true]
      );
      const createdCampaign = rows[0];
      const createdChapters = [];
      for (let i = 0; i < chapters.length; i++) {
        const chapterInput = chapters[i];
        const { rows: chapterRows } = await client.query(
          `INSERT INTO campaign_chapters (
             user_id, campaign_id, chapter_number, title, description, completion_condition,
             status, operation_duration_hours, operation_started_at, operation_attempts
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7 = 'in_progress' THEN NOW() ELSE NULL END,CASE WHEN $7 = 'in_progress' THEN 1 ELSE 0 END)
           RETURNING *`,
          [req.auth.userId, createdCampaign.id, i + 1, chapterInput.title, chapterInput.description || '', chapterInput.completionCondition || '', i === 0 ? 'in_progress' : 'locked', chapterInput.durationHours || 168]
        );
        const chapter = chapterRows[0];
        const createdMissions = [];
        for (let j = 0; j < chapterInput.missions.length; j++) {
          const mission = chapterInput.missions[j];
          const missionRegionId = mission.regionId === undefined
            ? regionId
            : await assertOwnedRealm(client, req.auth.userId, mission.regionId);
          const { rows: missionRows } = await client.query(
            `INSERT INTO campaign_missions (user_id, campaign_id, chapter_id, title, description, sort_order, region_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
            [req.auth.userId, createdCampaign.id, chapter.id, mission.title, mission.description || '', j, missionRegionId]
          );
          createdMissions.push(missionRows[0]);
        }
        createdChapters.push({ ...chapter, missions: createdMissions });
      }
      return { ...createdCampaign, chapters: createdChapters };
    });
    return created(res, campaign);
  })
);

router.patch(
  '/:id',
  validateBody(z.object({
    title: z.string().min(2).max(180).optional(),
    description: z.string().max(2000).optional(),
    storyEnabled: z.boolean().optional(),
    difficulty: z.enum(['normal', 'hard', 'epic', 'legendary', 'mythical']).optional(),
    regionId: z.string().uuid().nullable().optional(),
  })),
  asyncHandler(async (req, res) => {
    const { title, description, storyEnabled, difficulty, regionId } = req.body;
    if (regionId !== undefined) await assertOwnedRealm({ query }, req.auth.userId, regionId);
    const { rows } = await query(
      `UPDATE campaigns SET
         title = COALESCE($3, title), description = COALESCE($4, description),
         story_enabled = COALESCE($5, story_enabled), difficulty = COALESCE($6, difficulty),
         region_id = CASE WHEN $7::boolean THEN $8::uuid ELSE region_id END, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.auth.userId, title ?? null, description ?? null, storyEnabled ?? null, difficulty ?? null, regionId !== undefined, regionId ?? null]
    );
    if (!rows[0]) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    return ok(res, rows[0]);
  })
);

router.patch(
  '/chapters/:chapterId',
  validateBody(z.object({
    title: z.string().min(2).max(180).optional(),
    description: z.string().max(600).optional(),
    completionCondition: z.string().max(300).optional(),
    durationHours: z.number().int().min(1).max(8760).optional(),
  })),
  asyncHandler(async (req, res) => {
    const { title, description, completionCondition, durationHours } = req.body;
    const { rows } = await query(
      `UPDATE campaign_chapters SET
         title = COALESCE($3, title), description = COALESCE($4, description),
         completion_condition = COALESCE($5, completion_condition),
         operation_duration_hours = COALESCE($6, operation_duration_hours)
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.chapterId, req.auth.userId, title ?? null, description ?? null, completionCondition ?? null, durationHours ?? null]
    );
    if (!rows[0]) throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Chapter not found.');
    return ok(res, rows[0]);
  })
);

router.post(
  '/chapters/:chapterId/missions',
  validateBody(missionSchema),
  asyncHandler(async (req, res) => {
    const mission = await withTransaction(async (client) => {
      const chapter = await getOwnedChapter(client, req.params.chapterId, req.auth.userId);
      if (chapter.status === 'completed') throw new AppError(409, 'CHAPTER_COMPLETED', 'Completed chapters cannot receive new missions.');
      const { rows: campaignRows } = await client.query('SELECT region_id FROM campaigns WHERE id = $1 AND user_id = $2', [chapter.campaign_id, req.auth.userId]);
      const regionId = req.body.regionId === undefined
        ? campaignRows[0]?.region_id || null
        : await assertOwnedRealm(client, req.auth.userId, req.body.regionId);
      const { rows } = await client.query(
        `INSERT INTO campaign_missions (user_id, campaign_id, chapter_id, title, description, sort_order, region_id)
         VALUES ($1,$2,$3,$4,$5,(SELECT COUNT(*)::int FROM campaign_missions WHERE chapter_id = $3),$6) RETURNING *`,
        [req.auth.userId, chapter.campaign_id, chapter.id, req.body.title, req.body.description || '', regionId]
      );
      return rows[0];
    });
    return created(res, mission);
  })
);

router.patch(
  '/missions/:missionId',
  validateBody(z.object({
    title: z.string().min(2).max(200).optional(),
    description: z.string().max(2000).optional(),
    isCompleted: z.boolean().optional(),
    regionId: z.string().uuid().nullable().optional(),
  })),
  asyncHandler(async (req, res) => {
    const { title, description, isCompleted, regionId } = req.body;
    if (regionId !== undefined) await assertOwnedRealm({ query }, req.auth.userId, regionId);
    const mission = await withTransaction(async (client) => {
      const { rows: found } = await client.query(
        `SELECT cm.*, cc.status AS chapter_status, cc.operation_started_at, cc.operation_duration_hours
         FROM campaign_missions cm JOIN campaign_chapters cc ON cc.id = cm.chapter_id
         WHERE cm.id = $1 AND cm.user_id = $2 FOR UPDATE OF cm, cc`,
        [req.params.missionId, req.auth.userId]
      );
      const current = found[0];
      if (!current) throw new AppError(404, 'MISSION_NOT_FOUND', 'Mission not found.');
      if (current.chapter_status === 'completed' && (title !== undefined || description !== undefined || isCompleted !== undefined)) {
        throw new AppError(409, 'CHAPTER_COMPLETED', 'Completed chapter missions are locked.');
      }
      if (isCompleted !== undefined && current.chapter_status !== 'in_progress') {
        throw new AppError(409, 'OPERATION_NOT_ACTIVE', 'Start the operation before completing its missions.');
      }
      if (current.chapter_status === 'in_progress' && operationExpired(current)) {
        throw new AppError(409, 'OPERATION_EXPIRED', 'Restart the operation before changing its missions.');
      }
      const { rows } = await client.query(
        `UPDATE campaign_missions SET
           title = COALESCE($3, title), description = COALESCE($4, description),
           is_completed = COALESCE($5, is_completed),
           completed_at = CASE WHEN $5 IS NULL THEN completed_at WHEN $5 THEN NOW() ELSE NULL END,
           region_id = CASE WHEN $6::boolean THEN $7::uuid ELSE region_id END,
           updated_at = NOW()
         WHERE id = $1 AND user_id = $2 RETURNING *`,
        [req.params.missionId, req.auth.userId, title ?? null, description ?? null, isCompleted ?? null, regionId !== undefined, regionId ?? null]
      );
      return rows[0];
    });
    return ok(res, mission);
  })
);

router.delete(
  '/missions/:missionId',
  asyncHandler(async (req, res) => {
    const id = await withTransaction(async (client) => {
      const { rows: found } = await client.query(
        `SELECT cm.id, cm.chapter_id, cc.status,
                (SELECT COUNT(*)::int FROM campaign_missions WHERE chapter_id = cm.chapter_id) AS mission_count
         FROM campaign_missions cm JOIN campaign_chapters cc ON cc.id = cm.chapter_id
         WHERE cm.id = $1 AND cm.user_id = $2 FOR UPDATE OF cm, cc`,
        [req.params.missionId, req.auth.userId]
      );
      const mission = found[0];
      if (!mission) throw new AppError(404, 'MISSION_NOT_FOUND', 'Mission not found.');
      if (mission.status === 'completed') throw new AppError(409, 'CHAPTER_COMPLETED', 'Completed chapter missions are locked.');
      if (mission.mission_count <= 1) throw new AppError(409, 'LAST_MISSION', 'Each chapter must keep at least one real-life mission.');
      await client.query('DELETE FROM campaign_missions WHERE id = $1', [mission.id]);
      return mission.id;
    });
    return ok(res, { deleted: true, id });
  })
);

router.post(
  '/chapters/:chapterId/start',
  asyncHandler(async (req, res) => {
    const chapter = await withTransaction(async (client) => {
      const current = await getOwnedChapter(client, req.params.chapterId, req.auth.userId, true);
      if (current.status === 'completed' || current.status === 'locked') {
        throw new AppError(409, 'CHAPTER_UNAVAILABLE', 'This chapter is not ready to start.');
      }
      if (current.status === 'in_progress' && current.operation_started_at && !operationExpired(current)) return current;
      const { rows } = await client.query(
        `UPDATE campaign_chapters SET status = 'in_progress', operation_started_at = NOW(),
           operation_attempts = operation_attempts + 1 WHERE id = $1 RETURNING *`,
        [current.id]
      );
      return rows[0];
    });
    return ok(res, chapter);
  })
);

router.post(
  '/chapters/:chapterId/complete',
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      const chapter = await getOwnedChapter(client, req.params.chapterId, req.auth.userId, true);
      if (chapter.status !== 'in_progress') throw new AppError(409, 'OPERATION_NOT_ACTIVE', 'Start this chapter operation first.');
      if (operationExpired(chapter)) throw new AppError(409, 'OPERATION_EXPIRED', 'The operation timer expired. Restart the operation to continue.');
      const { rows: missionRows } = await client.query(
        `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_completed)::int AS completed
         FROM campaign_missions WHERE chapter_id = $1 AND user_id = $2`,
        [chapter.id, req.auth.userId]
      );
      const { total, completed } = missionRows[0];
      if (total > 0 && completed !== total) throw new AppError(409, 'MISSIONS_INCOMPLETE', 'Complete every real-life mission before finishing this operation.');
      const { rows: completedRows } = await client.query(
        `UPDATE campaign_chapters SET status = 'completed', completed_at = NOW()
         WHERE id = $1 RETURNING *`,
        [chapter.id]
      );
      await client.query(
        `UPDATE campaign_chapters SET status = 'available'
         WHERE campaign_id = $1 AND chapter_number = $2 AND status = 'locked'`,
        [chapter.campaign_id, chapter.chapter_number + 1]
      );
      const { rows: allChapters } = await client.query(
        'SELECT status FROM campaign_chapters WHERE campaign_id = $1',
        [chapter.campaign_id]
      );
      const done = allChapters.filter((row) => row.status === 'completed').length;
      const progressPct = allChapters.length ? Math.round((done / allChapters.length) * 100) : 0;
      await client.query(
        `UPDATE campaigns SET progress_pct = $2::numeric,
           status = CASE WHEN $2::numeric >= 100 THEN 'completed' ELSE status END,
           completed_at = CASE WHEN $2::numeric >= 100 THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           updated_at = NOW() WHERE id = $1`,
        [chapter.campaign_id, progressPct]
      );
      return { chapter: completedRows[0], campaignProgressPct: progressPct };
    });
    return ok(res, result);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE campaigns SET status = 'archived', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    return ok(res, { archived: true, id: rows[0].id });
  })
);

export default router;
