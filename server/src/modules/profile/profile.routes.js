import express from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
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
      displayName: z.string().min(2).max(120).optional(),
      timezone: z.string().min(2).max(64).optional(),
      dailyAvailableMinutes: z.number().int().min(15).max(960).optional(),
      onboardingCompleted: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { displayName, timezone, dailyAvailableMinutes, onboardingCompleted } = req.body;
    const { rows } = await query(
      `UPDATE user_profiles SET
         display_name = COALESCE($2, display_name),
         timezone = COALESCE($3, timezone),
         daily_available_minutes = COALESCE($4, daily_available_minutes),
         onboarding_completed = COALESCE($5, onboarding_completed),
         updated_at = NOW()
       WHERE user_id = $1
       RETURNING *`,
      [
        req.auth.userId,
        displayName ?? null,
        timezone ?? null,
        dailyAvailableMinutes ?? null,
        onboardingCompleted ?? null,
      ]
    );
    return ok(res, rows[0]);
  })
);

export default router;
