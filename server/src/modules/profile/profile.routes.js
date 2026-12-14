import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT u.id, u.email, u.is_owner, up.display_name, up.avatar_url, up.timezone,
              up.daily_available_minutes, up.onboarding_completed, up.created_at
       FROM users u
       JOIN user_profiles up ON up.user_id = u.id
       WHERE u.id = $1`,
      [req.auth.userId]
    );
    return ok(res, rows[0]);
  })
);

router.patch(
  '/',
  validateBody(
    z.object({
      displayName: z.string().min(2).max(80).optional(),
      dailyAvailableMinutes: z.number().int().min(15).max(960).optional(),
      onboardingCompleted: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { displayName, dailyAvailableMinutes, onboardingCompleted } = req.body;
    const updatedProfile = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE user_profiles SET
           display_name = COALESCE($2, display_name),
           daily_available_minutes = COALESCE($3, daily_available_minutes),
           onboarding_completed = COALESCE($4, onboarding_completed),
           updated_at = NOW()
         WHERE user_id = $1
         RETURNING *`,
        [
          req.auth.userId,
          displayName ?? null,
          dailyAvailableMinutes ?? null,
          onboardingCompleted ?? null,
        ]
      );
      if (displayName) {
        await client.query(
          'UPDATE hunter_profiles SET hunter_name = $2, updated_at = NOW() WHERE user_id = $1',
          [req.auth.userId, displayName]
        );
      }
      return rows[0];
    });
    return ok(res, updatedProfile);
  })
);

export default router;
