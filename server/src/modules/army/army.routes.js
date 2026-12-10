import express from 'express';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT ss.*,
              (usa.id IS NOT NULL) AS unlocked,
              usa.rank_level,
              usa.extracted_from,
              usa.unlocked_at
       FROM shadow_soldiers ss
       LEFT JOIN user_shadow_army usa ON usa.soldier_id = ss.id AND usa.user_id = $1
       ORDER BY ss.power_rating ASC`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

export default router;
