import express from 'express';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: owned } = await query(
      `SELECT ui.*, ii.code, ii.name, ii.description, ii.slot_code, ii.rarity,
              ii.set_name, ii.stat_bonuses, ii.visual_config, ii.gold_cost,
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
              EXISTS(SELECT 1 FROM user_inventory ui WHERE ui.item_id = ii.id AND ui.user_id = $1) AS owned
       FROM inventory_items ii
       ORDER BY ii.gold_cost ASC`,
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
        'SELECT * FROM inventory_items WHERE id = $1',
        [req.params.itemId]
      );
      const item = itemRows[0];
      if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item not found.');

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
      return { inventoryItem: invRows[0], goldRemaining: nextGold };
    });
    return ok(res, result);
  })
);

router.post(
  '/:userInventoryId/upgrade',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const result = await withTransaction(async (client) => {
      const { rows: invRows } = await client.query(
        `SELECT ui.*, ii.name, ii.gold_cost
         FROM user_inventory ui
         JOIN inventory_items ii ON ii.id = ui.item_id
         WHERE ui.id = $1 AND ui.user_id = $2 FOR UPDATE OF ui`,
        [req.params.userInventoryId, userId]
      );
      const inv = invRows[0];
      if (!inv) throw new AppError(404, 'INVENTORY_NOT_FOUND', 'Owned item not found.');
      if (inv.upgrade_level >= 10) {
        throw new AppError(400, 'MAX_UPGRADE', 'Item is already at maximum +10 enhancement.');
      }

      const cost = Math.round(50 + inv.upgrade_level * 75 + inv.gold_cost * 0.2);
      const { rows: hunterRows } = await client.query(
        'SELECT id, gold FROM hunter_profiles WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const hunter = hunterRows[0];
      if (hunter.gold < cost) {
        throw new AppError(400, 'INSUFFICIENT_GOLD', `Need ${cost} Gold to upgrade.`);
      }

      const nextGold = Number(hunter.gold) - cost;
      const nextLvl = inv.upgrade_level + 1;
      await client.query('UPDATE hunter_profiles SET gold = $2 WHERE id = $1', [
        hunter.id,
        nextGold,
      ]);
      await client.query('UPDATE user_inventory SET upgrade_level = $2 WHERE id = $1', [
        inv.id,
        nextLvl,
      ]);
      await client.query(
        `INSERT INTO item_upgrades (user_id, user_inventory_id, from_level, to_level, gold_spent)
         VALUES ($1,$2,$3,$4,$5)`,
        [userId, inv.id, inv.upgrade_level, nextLvl, cost]
      );
      await client.query(
        `INSERT INTO currency_transactions (user_id, hunter_id, amount, balance_after, source_type, source_id, reason)
         VALUES ($1,$2,$3,$4,'item_upgrade',$5,$6)`,
        [userId, hunter.id, -cost, nextGold, inv.id, `Upgraded ${inv.name} to +${nextLvl}`]
      );

      return { userInventoryId: inv.id, upgradeLevel: nextLvl, goldSpent: cost, goldRemaining: nextGold };
    });
    return ok(res, result);
  })
);

export default router;
