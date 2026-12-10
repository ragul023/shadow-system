import express from 'express';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { calculateOverallPower } from '../../services/progressionEngine.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

async function recalculatePowerForUser(client, userId) {
  const { rows: hRows } = await client.query(
    'SELECT * FROM hunter_profiles WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  const hunter = hRows[0];
  if (!hunter) return;

  const { rows: sRows } = await client.query(
    'SELECT * FROM hunter_stats WHERE hunter_id = $1',
    [hunter.id]
  );
  const { rows: equipRows } = await client.query(
    `SELECT ii.stat_bonuses, ui.upgrade_level
     FROM equipped_items ei
     JOIN user_inventory ui ON ui.id = ei.user_inventory_id
     JOIN inventory_items ii ON ii.id = ui.item_id
     WHERE ei.user_id = $1`,
    [userId]
  );
  let bonus = 0;
  for (const row of equipRows) {
    const mult = 1 + (row.upgrade_level || 0) * 0.15;
    for (const v of Object.values(row.stat_bonuses || {})) {
      bonus += Number(v || 0) * mult;
    }
  }
  const { rows: shadowRows } = await client.query(
    `SELECT COALESCE(SUM(ss.power_rating), 0) AS sp
     FROM user_shadow_army usa JOIN shadow_soldiers ss ON ss.id = usa.soldier_id
     WHERE usa.user_id = $1`,
    [userId]
  );
  const power = calculateOverallPower({
    level: hunter.level,
    stats: sRows[0],
    equipmentBonusTotal: bonus,
    shadowPower: Number(shadowRows[0]?.sp || 0),
    bossesDefeated: hunter.total_bosses_defeated,
  });
  await client.query('UPDATE hunter_profiles SET overall_power = $2 WHERE id = $1', [
    hunter.id,
    power,
  ]);
  return power;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: slots } = await query('SELECT * FROM equipment_slots ORDER BY sort_order ASC');
    const { rows: equipped } = await query(
      `SELECT ei.slot_code, ui.id AS user_inventory_id, ui.upgrade_level,
              ii.id AS item_id, ii.code, ii.name, ii.description, ii.rarity, ii.set_name, ii.stat_bonuses, ii.visual_config
       FROM equipped_items ei
       JOIN user_inventory ui ON ui.id = ei.user_inventory_id
       JOIN inventory_items ii ON ii.id = ui.item_id
       WHERE ei.user_id = $1`,
      [req.auth.userId]
    );
    return ok(res, { slots, equipped });
  })
);

router.post(
  '/equip/:userInventoryId',
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT ui.id, ii.slot_code, ii.name
         FROM user_inventory ui
         JOIN inventory_items ii ON ii.id = ui.item_id
         WHERE ui.id = $1 AND ui.user_id = $2 AND ui.quantity > 0`,
        [req.params.userInventoryId, req.auth.userId]
      );
      const item = rows[0];
      if (!item) throw new AppError(404, 'ITEM_NOT_OWNED', 'Owned inventory item not found.');

      await client.query(
        `INSERT INTO equipped_items (user_id, slot_code, user_inventory_id)
         VALUES ($1,$2,$3)
         ON CONFLICT (user_id, slot_code) DO UPDATE SET
           user_inventory_id = EXCLUDED.user_inventory_id,
           equipped_at = NOW()`,
        [req.auth.userId, item.slot_code, item.id]
      );

      const overallPower = await recalculatePowerForUser(client, req.auth.userId);
      return { equippedSlot: item.slot_code, itemName: item.name, overallPower };
    });
    return ok(res, result);
  })
);

router.delete(
  '/:slotCode',
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      await client.query(
        'DELETE FROM equipped_items WHERE user_id = $1 AND slot_code = $2',
        [req.auth.userId, req.params.slotCode]
      );
      const overallPower = await recalculatePowerForUser(client, req.auth.userId);
      return { unequippedSlot: req.params.slotCode, overallPower };
    });
    return ok(res, result);
  })
);

export default router;
