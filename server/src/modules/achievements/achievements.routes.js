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
      `SELECT a.*, au.unlocked_at, (au.id IS NOT NULL) AS unlocked
       FROM achievements a
       LEFT JOIN achievement_unlocks au ON au.achievement_id = a.id AND au.user_id = $1
       ORDER BY unlocked DESC, a.xp_reward ASC`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

export default router;
