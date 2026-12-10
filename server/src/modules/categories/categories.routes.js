import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT lc.*,
         (SELECT COUNT(*)::int FROM quests q WHERE q.category_id = lc.id AND q.is_archived = FALSE) AS quest_count,
         (SELECT COUNT(*)::int FROM quests q WHERE q.category_id = lc.id AND q.status = 'completed') AS completed_quest_count,
         (SELECT COUNT(*)::int FROM campaigns c WHERE c.category_id = lc.id) AS campaign_count
       FROM life_categories lc
       WHERE lc.user_id = $1 AND lc.is_archived = FALSE
       ORDER BY lc.sort_order ASC, lc.created_at ASC`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

router.post(
  '/',
  validateBody(
    z.object({
      name: z.string().min(2).max(80),
      description: z.string().max(400).optional(),
      icon: z.string().min(1).max(48).optional(),
      colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      defaultStats: z.record(z.string(), z.number().min(0).max(1)).optional(),
      createWorldRegion: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { name, description, icon, colorHex, defaultStats, createWorldRegion = true } = req.body;
    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')}_${Date.now().toString(36).slice(-4)}`;

    const cat = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO life_categories (user_id, slug, name, description, icon, color_hex, default_stats, is_default)
         VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE)
         RETURNING *`,
        [
          req.auth.userId,
          slug,
          name,
          description || '',
          icon || 'Compass',
          colorHex || '#36B8FF',
          JSON.stringify(defaultStats || { discipline: 0.5, focus: 0.5 }),
        ]
      );
      const createdCat = rows[0];

      if (createWorldRegion) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 6 + Math.random() * 2.5;
        await client.query(
          `INSERT INTO world_regions (
             user_id, category_id, slug, name, realm_theme, description,
             position_x, position_y, position_z, required_rank_order, is_unlocked, is_custom, unlocked_at
           ) VALUES ($1,$2,$3,$4,'custom_isle',$5,$6,$7,$8,1,TRUE,TRUE,NOW())`,
          [
            req.auth.userId,
            createdCat.id,
            slug,
            name,
            description || `Custom realm for ${name}`,
            Number((Math.cos(angle) * radius).toFixed(2)),
            Number((0.5 + Math.random() * 1.5).toFixed(2)),
            Number((Math.sin(angle) * radius).toFixed(2)),
          ]
        );
      }
      return createdCat;
    });

    return created(res, cat);
  })
);

router.patch(
  '/:id',
  validateBody(
    z.object({
      name: z.string().min(2).max(80).optional(),
      description: z.string().max(400).optional(),
      icon: z.string().max(48).optional(),
      colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      defaultStats: z.record(z.string(), z.number().min(0).max(1)).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { name, description, icon, colorHex, defaultStats } = req.body;
    const { rows } = await query(
      `UPDATE life_categories SET
         name = COALESCE($3, name),
         description = COALESCE($4, description),
         icon = COALESCE($5, icon),
         color_hex = COALESCE($6, color_hex),
         default_stats = COALESCE($7, default_stats),
         updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [
        req.params.id,
        req.auth.userId,
        name ?? null,
        description ?? null,
        icon ?? null,
        colorHex ?? null,
        defaultStats ? JSON.stringify(defaultStats) : null,
      ]
    );
    if (!rows[0]) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found.');
    return ok(res, rows[0]);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE life_categories SET is_archived = TRUE, updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found.');
    return ok(res, { archived: true, id: rows[0].id });
  })
);

export default router;
