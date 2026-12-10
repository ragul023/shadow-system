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
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [req.auth.userId]
    );
    const unreadCount = rows.filter((n) => !n.is_read).length;
    return ok(res, { notifications: rows, unreadCount });
  })
);

router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    await query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
      [req.params.id, req.auth.userId]
    );
    return ok(res, { read: true });
  })
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [
      req.auth.userId,
    ]);
    return ok(res, { readAll: true });
  })
);

export default router;
