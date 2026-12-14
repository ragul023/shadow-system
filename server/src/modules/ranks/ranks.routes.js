import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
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
    const { rows: claims } = await query(
      `SELECT rank_code, claimed_at, is_equipped
       FROM progression_claims WHERE user_id = $1 ORDER BY claimed_at ASC`,
      [req.auth.userId]
    );
    const claimedCodes = new Set(claims.map((claim) => claim.rank_code));
    // Keep hidden tiers secret until National Level (tier 7) or unlocked
    const visibleRanks = ranks.map((r) => {
      if (!r.is_hidden || currentOrder >= 7 || r.tier_order <= currentOrder) {
        return {
          ...r,
          masked: false,
          claimable: r.tier_order <= currentOrder && !claimedCodes.has(r.code),
          claimed: claimedCodes.has(r.code),
        };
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
    return ok(res, {
      ranks: visibleRanks,
      claims,
      activeBadgeRankCode: claims.find((claim) => claim.is_equipped)?.rank_code || null,
      progress: hunterRows[0],
    });
  })
);

router.post(
  '/:code/claim',
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      const { rows: hunters } = await client.query(
        `SELECT hp.id AS hunter_id, hr.tier_order AS current_order
         FROM hunter_profiles hp
         LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
         WHERE hp.user_id = $1 FOR UPDATE OF hp`,
        [req.auth.userId]
      );
      const hunter = hunters[0];
      if (!hunter) throw new AppError(404, 'HUNTER_NOT_FOUND', 'Hunter profile not found.');

      const { rows: ranks } = await client.query(
        'SELECT code, name, title, tier_order, evolution_stage FROM hunter_ranks WHERE code = $1',
        [req.params.code]
      );
      const rank = ranks[0];
      if (!rank) throw new AppError(404, 'RANK_NOT_FOUND', 'Progression form not found.');
      if (rank.tier_order > (hunter.current_order || 1)) {
        throw new AppError(403, 'RANK_LOCKED', 'This form has not been unlocked yet.');
      }

      const { rows: inserted } = await client.query(
        `INSERT INTO progression_claims (user_id, hunter_id, rank_code, is_equipped)
         VALUES ($1, $2, $3, NOT EXISTS (
           SELECT 1 FROM progression_claims WHERE hunter_id = $2 AND is_equipped = TRUE
         ))
         ON CONFLICT (hunter_id, rank_code) DO NOTHING
         RETURNING rank_code, claimed_at, is_equipped`,
        [req.auth.userId, hunter.hunter_id, rank.code]
      );
      if (!inserted[0]) {
        throw new AppError(409, 'RANK_ALREADY_CLAIMED', 'This form has already been claimed.');
      }
      let progressionItem = null;
      if (rank.code === 'HORN_TRUE_BANKAI') {
        const { rows: rewardRows } = await client.query(
          `SELECT id, code, name, description, slot_code, rarity, visual_config,
                  stat_bonuses, gold_cost, catalog_metadata
           FROM inventory_items WHERE code = 'bleach_true_zangetsu_final'`,
        );
        if (rewardRows[0]) {
          const reward = rewardRows[0];
          const { rows: ownedRows } = await client.query(
            `INSERT INTO user_inventory (user_id, item_id, quantity, acquired_via)
             VALUES ($1,$2,1,'progression_reward')
             ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = GREATEST(user_inventory.quantity, 1)
             RETURNING id`,
            [req.auth.userId, reward.id]
          );
          progressionItem = { ...reward, userInventoryId: ownedRows[0].id };
        }
      }
      return { rank, claim: inserted[0], progressionItem };
    });
    return ok(res, result, undefined, 201);
  })
);

router.post(
  '/:code/equip',
  asyncHandler(async (req, res) => {
    const equipped = await withTransaction(async (client) => {
      const { rows: ownership } = await client.query(
        `SELECT pc.hunter_id FROM progression_claims pc
         JOIN hunter_profiles hp ON hp.id = pc.hunter_id
         WHERE hp.user_id = $1 AND pc.rank_code = $2 FOR UPDATE OF pc`,
        [req.auth.userId, req.params.code]
      );
      if (!ownership[0]) {
        throw new AppError(404, 'RANK_NOT_CLAIMED', 'Claim this form before equipping its badge.');
      }
      const hunterId = ownership[0].hunter_id;
      await client.query(
        'UPDATE progression_claims SET is_equipped = FALSE WHERE hunter_id = $1 AND is_equipped = TRUE',
        [hunterId]
      );
      const { rows } = await client.query(
        `UPDATE progression_claims SET is_equipped = TRUE
         WHERE hunter_id = $1 AND rank_code = $2 RETURNING rank_code, is_equipped`,
        [hunterId, req.params.code]
      );
      return rows[0];
    });
    return ok(res, equipped);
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
