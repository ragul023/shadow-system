import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';
import { grantProgressionRewards } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT b.*,
              bv.defeated_at AS user_defeated_at,
              bv.verification_notes
       FROM boss_encounters b
       JOIN dungeons d ON d.id = b.dungeon_id AND d.story_path_number IS NOT NULL
       LEFT JOIN boss_victories bv ON bv.boss_id = b.id AND bv.user_id = $1
       WHERE b.user_id IS NULL OR b.user_id = $1
       ORDER BY b.xp_reward ASC`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

router.post(
  '/:id/victory',
  validateBody(
    z.object({
      verificationNotes: z.string().min(8).max(2000),
    })
  ),
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const result = await withTransaction(async (client) => {
      const { rows: bRows } = await client.query(
        `SELECT b.*, d.story_path_number
         FROM boss_encounters b JOIN dungeons d ON d.id = b.dungeon_id
         WHERE b.id = $1 AND (b.user_id IS NULL OR b.user_id = $2) AND d.story_path_number IS NOT NULL
         FOR UPDATE OF b`,
        [req.params.id, userId]
      );
      const boss = bRows[0];
      if (!boss) throw new AppError(404, 'BOSS_NOT_FOUND', 'Boss encounter not found.');

      const { rows: clearedInstances } = await client.query(
        `SELECT id, region_id FROM dungeon_runs WHERE user_id = $1 AND dungeon_id = $2 AND status = 'completed'
         ORDER BY completed_at DESC NULLS LAST LIMIT 1`,
        [userId, boss.dungeon_id]
      );
      if (!clearedInstances[0]) {
        throw new AppError(403, 'INSTANCE_NOT_CLEARED', 'Clear this boss’s linked real-life instance before claiming victory.');
      }

      const { rows: existingVic } = await client.query(
        'SELECT id FROM boss_victories WHERE user_id = $1 AND boss_id = $2',
        [userId, boss.id]
      );
      if (existingVic.length > 0) {
        throw new AppError(409, 'BOSS_ALREADY_DEFEATED', 'You have already conquered this Boss.');
      }

      const progression = await grantProgressionRewards(client, {
        userId,
        xpAmount: boss.xp_reward,
        goldAmount: boss.currency_reward,
        statDeltas: { strength: 1.5, intelligence: 1.5, discipline: 1.8, wisdom: 1.5 },
        sourceType: 'boss',
        sourceId: boss.id,
        regionId: clearedInstances[0].region_id,
        idempotencyKey: `boss:${userId}:${boss.id}`,
        reason: `Boss Defeated: ${boss.name}`,
        incrementBossCount: true,
        incrementMilestoneCount: true,
      });

      await client.query(
        `INSERT INTO boss_victories (user_id, boss_id, verification_notes, xp_granted, currency_granted)
         VALUES ($1,$2,$3,$4,$5)`,
        [userId, boss.id, req.body.verificationNotes, progression.xpEarned, progression.goldEarned]
      );

      let unlockedItem = null;
      if (boss.reward_item_code) {
        const { rows: itemRows } = await client.query(
          'SELECT * FROM inventory_items WHERE code = $1',
          [boss.reward_item_code]
        );
        if (itemRows[0]) {
          await client.query(
            `INSERT INTO user_inventory (user_id, item_id, quantity, acquired_via)
             VALUES ($1,$2,1,'boss_drop')
             ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + 1`,
            [userId, itemRows[0].id]
          );
          unlockedItem = itemRows[0];
        }
      }

      let unlockedSoldier = null;
      if (boss.reward_soldier_code) {
        const { rows: solRows } = await client.query(
          'SELECT * FROM shadow_soldiers WHERE code = $1',
          [boss.reward_soldier_code]
        );
        if (solRows[0]) {
          await client.query(
            `INSERT INTO user_shadow_army (user_id, soldier_id, extracted_from)
             VALUES ($1,$2,$3)
             ON CONFLICT (user_id, soldier_id) DO NOTHING`,
            [userId, solRows[0].id, boss.name]
          );
          unlockedSoldier = solRows[0];
        }
      }

      await client.query(
        `INSERT INTO notifications (user_id, type, title, message)
         VALUES ($1,'boss_victory',$2,$3)`,
        [
          userId,
          `[SYSTEM] Boss Vanquished: ${boss.name}`,
          `Earned ${boss.xp_reward} XP & ${boss.currency_reward} Gold.${
            unlockedSoldier ? ` Shadow Extraction succeeded: ${unlockedSoldier.name} joined your Shadow Army!` : ''
          }`,
        ]
      );

      const achievements = await evaluateAchievements(client, userId);

      return {
        boss,
        progression,
        unlockedItem,
        unlockedSoldier,
        achievements,
      };
    });

    return ok(res, result);
  })
);

export default router;
