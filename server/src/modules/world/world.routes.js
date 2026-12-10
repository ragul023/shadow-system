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
              (SELECT COUNT(*)::int FROM quests q WHERE q.category_id = wr.category_id AND q.is_archived = FALSE AND q.status != 'completed') AS active_quests,
              (SELECT COUNT(*)::int FROM campaigns c WHERE c.category_id = wr.category_id AND c.status = 'active') AS active_campaigns
       FROM world_regions wr
       LEFT JOIN life_categories lc ON lc.id = wr.category_id
       WHERE wr.user_id = $1
       ORDER BY wr.required_rank_order ASC, wr.created_at ASC`,
      [req.auth.userId]
    );
    return ok(res, regions);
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
    const region = regionRows[0];
    if (!region) throw new AppError(404, 'REGION_NOT_FOUND', 'World region not found.');

    const { rows: quests } = region.category_id
      ? await query(
          `SELECT * FROM quests WHERE user_id = $1 AND category_id = $2 AND is_archived = FALSE ORDER BY created_at DESC LIMIT 20`,
          [req.auth.userId, region.category_id]
        )
      : { rows: [] };

    const { rows: campaigns } = region.category_id
      ? await query(
          `SELECT * FROM campaigns WHERE user_id = $1 AND category_id = $2 AND status != 'archived'`,
          [req.auth.userId, region.category_id]
        )
      : { rows: [] };

    return ok(res, { region, quests, campaigns });
  })
);

export default router;
