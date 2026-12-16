import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { STAT_KEYS, xpRequiredForLevel } from '../../config/progression.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { calculateOverallPower } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const { rows: hunterRows } = await query(
      `SELECT hp.*, hr.code AS rank_code, hr.name AS rank_name, hr.title AS rank_title,
              hr.tier_order AS rank_order, hr.color_hex AS rank_color, hr.aura_effect,
              hr.is_hidden AS rank_is_hidden
       FROM hunter_profiles hp
       LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
       WHERE hp.user_id = $1`,
      [userId]
    );
    const hunter = hunterRows[0];
    if (!hunter) throw new AppError(404, 'HUNTER_NOT_FOUND', 'Hunter profile not found.');

    const { rows: statRows } = await query(
      'SELECT * FROM hunter_stats WHERE hunter_id = $1',
      [hunter.id]
    );
    const { rows: nextRankRows } = await query(
      `SELECT hr.*,(hr.tier_order <= $2) AS claimable
       FROM hunter_ranks hr
       WHERE hr.tier_order > $2 OR (
         hr.tier_order <= $2 AND NOT EXISTS (
           SELECT 1 FROM progression_claims pc
           WHERE pc.user_id=$1 AND pc.rank_code=hr.code
         )
       )
       ORDER BY CASE WHEN hr.tier_order <= $2 THEN 0 ELSE 1 END,hr.tier_order ASC
       LIMIT 1`,
      [userId, hunter.rank_order || 1]
    );
    const { rows: evolutions } = await query(
      `SELECT heh.*, ae.name AS stage_name, ae.description, ae.visual_config
       FROM hunter_evolution_history heh
       LEFT JOIN avatar_evolutions ae ON ae.stage_number = heh.evolution_stage
       WHERE heh.user_id = $1
       ORDER BY heh.evolution_stage ASC`,
      [userId]
    );
    const { rows: equipped } = await query(
      `SELECT ei.slot_code, ui.id AS user_inventory_id, ui.upgrade_level,
              ii.code, ii.name, ii.rarity, ii.stat_bonuses, ii.visual_config
       FROM equipped_items ei
       JOIN user_inventory ui ON ui.id = ei.user_inventory_id
       JOIN inventory_items ii ON ii.id = ui.item_id
       WHERE ei.user_id = $1
         AND ei.slot_code IN ('zanpakuto','spiritual_pressure','hado','combat_skill')`,
      [userId]
    );

    const stats = statRows[0];
    const totalStats = STAT_KEYS.reduce((s, k) => s + Number(stats?.[k] || 0), 0);

    return ok(res, {
      hunter: {
        ...hunter,
        xpToNextLevel: xpRequiredForLevel(hunter.level),
        totalStats: Number(totalStats.toFixed(2)),
      },
      stats,
      nextRank: nextRankRows[0] || null,
      evolutions,
      equipped,
    });
  })
);

router.patch(
  '/',
  validateBody(
    z.object({
      hunterName: z.string().min(2).max(80).optional(),
      activeTitle: z.string().min(2).max(120).optional(),
      acknowledgeRankUp: z.boolean().optional(),
      allocateStat: z
        .object({
          statKey: z.enum(STAT_KEYS),
          points: z.number().int().min(1).max(50),
        })
        .optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const { hunterName, activeTitle, acknowledgeRankUp, allocateStat } = req.body;

    const updated = await withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT * FROM hunter_profiles WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const hunter = rows[0];
      if (!hunter) throw new AppError(404, 'HUNTER_NOT_FOUND', 'Hunter not found.');

      if (activeTitle) {
        const titles = Array.isArray(hunter.unlocked_titles) ? hunter.unlocked_titles : [];
        if (!titles.includes(activeTitle)) {
          throw new AppError(400, 'TITLE_LOCKED', 'You have not unlocked that title yet.');
        }
      }

      if (allocateStat) {
        if (hunter.stat_points < allocateStat.points) {
          throw new AppError(400, 'INSUFFICIENT_STAT_POINTS', 'Not enough unspent Stat Points.');
        }
        const { rows: sRows } = await client.query(
          'SELECT * FROM hunter_stats WHERE hunter_id = $1 FOR UPDATE',
          [hunter.id]
        );
        const prevVal = Number(sRows[0][allocateStat.statKey] || 10);
        const nextVal = Number((prevVal + allocateStat.points).toFixed(2));
        await client.query(
          `UPDATE hunter_stats SET ${allocateStat.statKey} = $2, updated_at = NOW() WHERE hunter_id = $1`,
          [hunter.id, nextVal]
        );
        await client.query(
          `INSERT INTO stat_history (user_id, hunter_id, stat_key, delta, previous_value, new_value, source_type, reason)
           VALUES ($1,$2,$3,$4,$5,$6,'stat_allocation','Allocated level-up Stat Points')`,
          [userId, hunter.id, allocateStat.statKey, allocateStat.points, prevVal, nextVal]
        );
        sRows[0][allocateStat.statKey] = nextVal;
        const newPower = calculateOverallPower({
          level: hunter.level,
          stats: sRows[0],
          bossesDefeated: hunter.total_bosses_defeated,
        });
        await client.query(
          `UPDATE hunter_profiles SET stat_points = stat_points - $2, overall_power = $3 WHERE id = $1`,
          [hunter.id, allocateStat.points, newPower]
        );
      }

      const { rows: finalRows } = await client.query(
        `UPDATE hunter_profiles SET
           hunter_name = COALESCE($2, hunter_name),
           active_title = COALESCE($3, active_title),
           pending_rank_up_cinematic = CASE WHEN $4 = TRUE THEN FALSE ELSE pending_rank_up_cinematic END,
           updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [hunter.id, hunterName ?? null, activeTitle ?? null, acknowledgeRankUp ?? false]
      );
      return finalRows[0];
    });

    return ok(res, updated);
  })
);

export default router;
