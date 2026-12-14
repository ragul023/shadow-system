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

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT p.*, c.title AS campaign_title, lc.name AS category_name, wr.name AS realm_name
       FROM projects p
       LEFT JOIN campaigns c ON c.id = p.campaign_id
       LEFT JOIN life_categories lc ON lc.id = p.category_id
       LEFT JOIN world_regions wr ON wr.id = p.region_id
       WHERE p.user_id = $1 AND p.status != 'archived'
       ORDER BY p.created_at DESC`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

router.post(
  '/',
  validateBody(
    z.object({
      title: z.string().min(2).max(180),
      description: z.string().max(1500).optional(),
      campaignId: z.string().uuid().nullable().optional(),
      chapterId: z.string().uuid().nullable().optional(),
      milestoneId: z.string().uuid().nullable().optional(),
      categoryId: z.string().uuid().nullable().optional(),
      regionId: z.string().uuid().nullable().optional(),
      dueDate: z.string().nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { title, description, campaignId, chapterId, milestoneId, categoryId, regionId: requestedRegionId, dueDate } =
      req.body;
    const rows = await withTransaction(async (client) => {
      const regionId = await assertOwnedRealm(client, req.auth.userId, requestedRegionId);
      const { rows: createdRows } = await client.query(
        `INSERT INTO projects (user_id, campaign_id, chapter_id, milestone_id, category_id, region_id, title, description, due_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [req.auth.userId, campaignId || null, chapterId || null, milestoneId || null, categoryId || null, regionId, title, description || '', dueDate || null]
      );
      return createdRows;
    });
    return created(res, rows[0]);
  })
);

router.patch(
  '/:id',
  validateBody(
    z.object({
      status: z.enum(['planned', 'active', 'paused', 'completed', 'archived']).optional(),
      progressPct: z.number().min(0).max(100).optional(),
      regionId: z.string().uuid().nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { regionId } = req.body;
    if (regionId !== undefined) await assertOwnedRealm({ query }, req.auth.userId, regionId);
    const { rows } = await query(
      `UPDATE projects SET
         status = COALESCE($3, status),
         progress_pct = COALESCE($4, progress_pct),
         region_id = CASE WHEN $5::boolean THEN $6::uuid ELSE region_id END,
         completed_at = CASE WHEN $3 = 'completed' THEN NOW() ELSE completed_at END,
         updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING *`,
      [req.params.id, req.auth.userId, req.body.status ?? null, req.body.progressPct ?? null, regionId !== undefined, regionId ?? null]
    );
    if (!rows[0]) throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found.');
    return ok(res, rows[0]);
  })
);

export default router;
