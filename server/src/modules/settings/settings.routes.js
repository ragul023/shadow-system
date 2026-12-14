import express from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler, ok } from '../../utils/http.js';

const BGM_TRACK_IDS = [
  'number-one-bankai',
  'escalon',
  'clavar-la-espada',
  'number-one',
  'standup-be-strong',
  'treachery',
];

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      'SELECT * FROM system_settings WHERE user_id = $1',
      [req.auth.userId]
    );
    return ok(res, rows[0]);
  })
);

router.patch(
  '/',
  validateBody(
    z.object({
      audio_enabled: z.boolean().optional(),
      autoplay_audio: z.boolean().optional(),
      reduced_audio: z.boolean().optional(),
      master_volume: z.number().min(0).max(1).optional(),
      music_volume: z.number().min(0).max(1).optional(),
      bgm_track: z.enum(BGM_TRACK_IDS).optional(),
      sfx_volume: z.number().min(0).max(1).optional(),
      cinematics_enabled: z.boolean().optional(),
      reduced_motion: z.boolean().optional(),
      low_performance_mode: z.boolean().optional(),
      graphics_quality: z.enum(['low', 'medium', 'ultra']).optional(),
      fallback_2d_mode: z.boolean().optional(),
      notifications_in_app: z.boolean().optional(),
      notifications_browser: z.boolean().optional(),
      notifications_streak: z.boolean().optional(),
      streak_reminder_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
      ai_mentor_enabled: z.boolean().optional(),
      ai_tone: z.enum(['strict', 'balanced', 'supportive']).optional(),
      privacy_lock: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const fields = Object.entries(req.body);
    if (fields.length === 0) {
      const { rows } = await query('SELECT * FROM system_settings WHERE user_id = $1', [
        req.auth.userId,
      ]);
      return ok(res, rows[0]);
    }
    const sets = fields.map(([k], idx) => `${k} = $${idx + 2}`);
    const values = fields.map(([, v]) => v);
    const { rows } = await query(
      `UPDATE system_settings SET ${sets.join(', ')}, updated_at = NOW() WHERE user_id = $1 RETURNING *`,
      [req.auth.userId, ...values]
    );
    return ok(res, rows[0]);
  })
);

export default router;
