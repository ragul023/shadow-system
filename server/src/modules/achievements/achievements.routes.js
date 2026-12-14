import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';
import { evaluateAchievements } from '../../services/achievementEvaluator.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT a.*, au.unlocked_at, au.claimed_at, (au.id IS NOT NULL) AS unlocked
       FROM achievements a
       JOIN achievement_unlocks au ON au.achievement_id = a.id AND au.user_id = $1
       ORDER BY au.unlocked_at DESC`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

router.get('/pending', asyncHandler(async (req, res) => {
  const pending = await withTransaction(async (client) => {
    await evaluateAchievements(client, req.auth.userId);
    const { rows } = await client.query(
      `SELECT a.*, au.id AS unlock_id, au.unlocked_at
       FROM achievements a
       JOIN achievement_unlocks au ON au.achievement_id=a.id AND au.user_id=$1
       WHERE au.claimed_at IS NULL
       ORDER BY au.unlocked_at ASC
       LIMIT 30`,
      [req.auth.userId]
    );
    return rows;
  });
  return ok(res, pending);
}));

router.post('/:id/claim', asyncHandler(async (req, res) => {
  const achievementId = z.string().uuid().parse(req.params.id);
  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE achievement_unlocks SET claimed_at=COALESCE(claimed_at,NOW())
       WHERE achievement_id=$1 AND user_id=$2
       RETURNING id,achievement_id,unlocked_at,claimed_at`,
      [achievementId, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'ACHIEVEMENT_NOT_UNLOCKED', 'This achievement has not been unlocked.');
    const { rows: achievementRows } = await client.query(
      'SELECT * FROM achievements WHERE id=$1',
      [rows[0].achievement_id]
    );
    return { ...achievementRows[0], ...rows[0] };
  });
  return ok(res, result);
}));

export default router;
