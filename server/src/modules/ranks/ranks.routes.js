import express from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: hunterRows } = await query(
      `SELECT hp.level, hp.total_milestones_completed, hp.total_bosses_defeated, hp.longest_streak,
              hr.tier_order AS current_rank_order
       FROM hunter_profiles hp
       LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
       WHERE hp.user_id = $1`,
      [req.auth.userId]
    );
    const currentOrder = hunterRows[0]?.current_rank_order || 1;
    const { rows: ranks } = await query(
      'SELECT * FROM hunter_ranks ORDER BY tier_order ASC'
    );
    // Keep hidden tiers secret until National Level (tier 7) or unlocked
    const visibleRanks = ranks.map((r) => {
      if (!r.is_hidden || currentOrder >= 7 || r.tier_order <= currentOrder) {
        return { ...r, masked: false };
      }
      return {
        id: r.id,
        code: r.code,
        name: '??? (Hidden Tier)',
        title: 'Sealed Sovereign Tier',
        tier_order: r.tier_order,
        is_hidden: true,
        masked: true,
        color_hex: '#702DAB',
      };
    });
    return ok(res, { ranks: visibleRanks, progress: hunterRows[0] });
  })
);

router.patch(
  '/:code',
  validateBody(
    z.object({
      minLevel: z.number().int().min(1).max(500).optional(),
      minTotalStats: z.number().min(40).max(20000).optional(),
      minMilestones: z.number().int().min(0).max(500).optional(),
      minBosses: z.number().int().min(0).max(500).optional(),
      minStreak: z.number().int().min(0).max(1000).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    if (!req.auth.isOwner) {
      throw new AppError(403, 'OWNER_ONLY', 'Only the System Owner may tune rank thresholds.');
    }
    const { minLevel, minTotalStats, minMilestones, minBosses, minStreak } = req.body;
    const { rows } = await query(
      `UPDATE hunter_ranks SET
         min_level = COALESCE($2, min_level),
         min_total_stats = COALESCE($3, min_total_stats),
         min_milestones = COALESCE($4, min_milestones),
         min_bosses = COALESCE($5, min_bosses),
         min_streak = COALESCE($6, min_streak)
       WHERE code = $1
       RETURNING *`,
      [
        req.params.code,
        minLevel ?? null,
        minTotalStats ?? null,
        minMilestones ?? null,
        minBosses ?? null,
        minStreak ?? null,
      ]
    );
    if (!rows[0]) throw new AppError(404, 'RANK_NOT_FOUND', 'Rank code not found.');
    return ok(res, rows[0]);
  })
);

export default router;
