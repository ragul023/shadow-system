import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { STAT_KEYS } from '../../config/progression.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { recordAuditLog } from '../../services/auditService.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const { rows: statsRows } = await query(
      `SELECT hs.*
       FROM hunter_stats hs
       JOIN hunter_profiles hp ON hp.id = hs.hunter_id
       WHERE hp.user_id = $1`,
      [userId]
    );
    const { rows: history } = await query(
      `SELECT * FROM stat_history
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 40`,
      [userId]
    );
    return ok(res, { stats: statsRows[0], history });
  })
);

router.post(
  '/correct',
  validateBody(
    z.object({
      statKey: z.enum(STAT_KEYS),
      newValue: z.number().min(0).max(5000),
      reason: z.string().min(4).max(300),
    })
  ),
  asyncHandler(async (req, res) => {
    const { statKey, newValue, reason } = req.body;
    const result = await withTransaction(async (client) => {
      const { rows: hunterRows } = await client.query(
        'SELECT id FROM hunter_profiles WHERE user_id = $1 FOR UPDATE',
        [req.auth.userId]
      );
      const hunter = hunterRows[0];
      if (!hunter) throw new AppError(404, 'HUNTER_NOT_FOUND', 'Hunter not found.');

      const { rows: statRows } = await client.query(
        'SELECT * FROM hunter_stats WHERE hunter_id = $1 FOR UPDATE',
        [hunter.id]
      );
      const prevVal = Number(statRows[0][statKey]);
      const roundedNew = Number(newValue.toFixed(2));
      const delta = Number((roundedNew - prevVal).toFixed(2));

      await client.query(
        `UPDATE hunter_stats SET ${statKey} = $2, updated_at = NOW() WHERE hunter_id = $1`,
        [hunter.id, roundedNew]
      );

      const { rows: histRows } = await client.query(
        `INSERT INTO stat_history (
           user_id, hunter_id, stat_key, delta, previous_value, new_value,
           source_type, reason, is_correction
         ) VALUES ($1,$2,$3,$4,$5,$6,'user_correction',$7,TRUE)
         RETURNING *`,
        [req.auth.userId, hunter.id, statKey, delta, prevVal, roundedNew, reason]
      );

      await recordAuditLog(client, {
        userId: req.auth.userId,
        action: 'STAT_CORRECTION',
        entityType: 'hunter_stats',
        entityId: hunter.id,
        details: { statKey, prevVal, roundedNew, reason },
        ipAddress: req.ip,
      });

      return histRows[0];
    });
    return ok(res, result);
  })
);

export default router;
