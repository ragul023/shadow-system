import express from 'express';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);
const STORE_CATALOG_FILTER = `(
  left(ii.code, 3) IN ('zs_', 'rp_', 'ki_', 'co_')
  OR left(ii.code, 4) IN ('zsh_', 'zbk_')
  OR ii.code = 'bleach_true_zangetsu_final'
)`;

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: owned } = await query(
      `SELECT ui.*, ii.code, ii.name, ii.description, ii.slot_code, ii.rarity,
              ii.set_name, ii.stat_bonuses, ii.visual_config, ii.gold_cost,
              ii.catalog_metadata, ii.acquisition_mode, ii.required_rank_order,
              (ei.user_inventory_id IS NOT NULL) AS is_equipped
       FROM user_inventory ui
       JOIN inventory_items ii ON ii.id = ui.item_id
       LEFT JOIN equipped_items ei ON ei.user_inventory_id = ui.id AND ei.user_id = $1
       WHERE ui.user_id = $1 AND ui.quantity > 0
       ORDER BY ii.gold_cost DESC`,
      [req.auth.userId]
    );
    const { rows: catalog } = await query(
      `SELECT ii.*,
              EXISTS(SELECT 1 FROM user_inventory ui WHERE ui.item_id = ii.id AND ui.user_id = $1 AND ui.quantity > 0) AS owned,
              COALESCE(hr.tier_order, 1)::int AS current_rank_order,
              (COALESCE(hr.tier_order, 1) >= ii.required_rank_order) AS rank_unlocked,
              (SELECT next_rank.name FROM hunter_ranks next_rank WHERE next_rank.tier_order = ii.required_rank_order) AS required_rank_name
       FROM inventory_items ii
       LEFT JOIN hunter_profiles hp ON hp.user_id = $1
       LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
       WHERE ${STORE_CATALOG_FILTER}
       ORDER BY ii.required_rank_order ASC,
                COALESCE((ii.catalog_metadata->>'power_rating')::int, 0) ASC,
                ii.gold_cost ASC`,
      [req.auth.userId]
    );
    return ok(res, { owned, catalog });
  })
);

router.post(
  '/acquire/:itemId',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const result = await withTransaction(async (client) => {
      const { rows: itemRows } = await client.query(
        `SELECT ii.*, COALESCE(hr.tier_order, 1)::int AS current_rank_order,
                hr.name AS current_rank_name,
                EXISTS(SELECT 1 FROM user_inventory ui WHERE ui.user_id = $2 AND ui.item_id = ii.id AND ui.quantity > 0) AS already_owned
         FROM inventory_items ii
         LEFT JOIN hunter_profiles hp ON hp.user_id = $2
         LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
         WHERE ii.id = $1 AND ${STORE_CATALOG_FILTER}`,
        [req.params.itemId, req.auth.userId]
      );
      const item = itemRows[0];
      if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Store item not found.');
      if (item.acquisition_mode !== 'coins') {
        throw new AppError(403, 'PROGRESSION_REWARD_ONLY', 'This item is awarded through Soul Reaper progression.');
      }
      if (Number(item.current_rank_order) < Number(item.required_rank_order)) {
        throw new AppError(403, 'RANK_LOCKED', `Reach ${item.unlock_condition} to unlock this item.`);
      }
      if (item.already_owned) throw new AppError(409, 'ITEM_ALREADY_OWNED', 'You already own this item.');

      const { rows: hunterRows } = await client.query(
        'SELECT id, gold FROM hunter_profiles WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const hunter = hunterRows[0];
      if (hunter.gold < item.gold_cost) {
        throw new AppError(400, 'INSUFFICIENT_GOLD', 'Not enough Gold to acquire this item.');
      }

      const nextGold = Number(hunter.gold) - item.gold_cost;
      await client.query('UPDATE hunter_profiles SET gold = $2 WHERE id = $1', [
        hunter.id,
        nextGold,
      ]);
      await client.query(
        `INSERT INTO currency_transactions (user_id, hunter_id, amount, balance_after, source_type, source_id, reason)
         VALUES ($1,$2,$3,$4,'item_acquire',$5,$6)`,
        [userId, hunter.id, -item.gold_cost, nextGold, item.id, `Acquired ${item.name}`]
      );

      const { rows: invRows } = await client.query(
        `INSERT INTO user_inventory (user_id, item_id, quantity, acquired_via)
         VALUES ($1,$2,1,'system_store')
         ON CONFLICT (user_id, item_id) DO UPDATE SET quantity = user_inventory.quantity + 1
         RETURNING *`,
        [userId, item.id]
      );
      return { inventoryItem: invRows[0], goldRemaining: nextGold, item: { ...item, acquisition_mode: 'coins' } };
    });
    return ok(res, result);
  })
);

export default router;
