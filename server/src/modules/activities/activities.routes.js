import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { uploadEvidence } from '../../middleware/upload.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';
import { assertOwnedRealm } from '../../services/realmAccess.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT a.*, q.name AS quest_name
       FROM activity_sessions a
       LEFT JOIN quests q ON q.id = a.quest_id
       WHERE a.user_id = $1
       ORDER BY a.created_at DESC
       LIMIT 30`,
      [req.auth.userId]
    );
    return ok(res, rows);
  })
);

router.post(
  '/start',
  validateBody(
    z.object({
      title: z.string().min(2).max(180),
      questId: z.string().uuid().nullable().optional(),
      categoryId: z.string().uuid().nullable().optional(),
      regionId: z.string().uuid().nullable().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const rows = await withTransaction(async (client) => {
      let regionId = req.body.regionId || null;
      if (req.body.questId) {
        const { rows: questRows } = await client.query(
          'SELECT region_id FROM quests WHERE id = $1 AND user_id = $2',
          [req.body.questId, req.auth.userId]
        );
        if (!questRows[0]) throw new AppError(404, 'QUEST_NOT_FOUND', 'Quest not found.');
        regionId = questRows[0].region_id;
      }
      await assertOwnedRealm(client, req.auth.userId, regionId);
      const { rows: sessionRows } = await client.query(
        `INSERT INTO activity_sessions (user_id, quest_id, category_id, region_id, title, status, last_resumed_at)
         VALUES ($1,$2,$3,$4,$5,'running',NOW()) RETURNING *`,
        [req.auth.userId, req.body.questId || null, req.body.categoryId || null, regionId, req.body.title]
      );
      return sessionRows;
    });
    return created(res, rows[0]);
  })
);

router.post(
  '/:id/pause',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE activity_sessions SET
         accumulated_seconds = accumulated_seconds + GREATEST(0, EXTRACT(EPOCH FROM (NOW() - COALESCE(last_resumed_at, started_at)))::int),
         status = 'paused',
         last_resumed_at = NULL
       WHERE id = $1 AND user_id = $2 AND status = 'running'
       RETURNING *`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'SESSION_NOT_FOUND', 'Running session not found.');
    return ok(res, rows[0]);
  })
);

router.post(
  '/:id/resume',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE activity_sessions SET status = 'running', last_resumed_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status = 'paused'
       RETURNING *`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'SESSION_NOT_FOUND', 'Paused session not found.');
    return ok(res, rows[0]);
  })
);

router.post(
  '/:id/stop',
  validateBody(z.object({ notes: z.string().max(1000).optional() })),
  asyncHandler(async (req, res) => {
    const session = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE activity_sessions SET
           accumulated_seconds = CASE
             WHEN status = 'running' THEN accumulated_seconds + GREATEST(0, EXTRACT(EPOCH FROM (NOW() - COALESCE(last_resumed_at, started_at)))::int)
             ELSE accumulated_seconds
           END,
           status = 'completed',
           ended_at = NOW(),
           notes = COALESCE($3, notes)
         WHERE id = $1 AND user_id = $2 AND status IN ('running','paused')
         RETURNING *`,
        [req.params.id, req.auth.userId, req.body.notes ?? null]
      );
      const s = rows[0];
      if (!s) throw new AppError(404, 'SESSION_NOT_FOUND', 'Active session not found.');

      if (s.quest_id) {
        const addedMinutes = Math.max(1, Math.round(s.accumulated_seconds / 60));
        await client.query(
          `UPDATE quests SET actual_minutes = COALESCE(actual_minutes, 0) + $2, updated_at = NOW()
           WHERE id = $1 AND user_id = $3`,
          [s.quest_id, addedMinutes, req.auth.userId]
        );
      }
      return s;
    });
    return ok(res, session);
  })
);

router.post(
  '/evidence',
  uploadEvidence.array('files', 5),
  asyncHandler(async (req, res) => {
    const { questId, activitySessionId } = req.body;
    const files = req.files || [];
    if (!files.length) throw new AppError(400, 'NO_FILES', 'No valid files uploaded.');

    const saved = [];
    for (const f of files) {
      const { rows } = await query(
        `INSERT INTO evidence_files (user_id, quest_id, activity_session_id, original_name, stored_name, mime_type, size_bytes)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [
          req.auth.userId,
          questId || null,
          activitySessionId || null,
          f.originalname,
          f.filename,
          f.mimetype,
          f.size,
        ]
      );
      saved.push(rows[0]);
    }
    return created(res, saved);
  })
);

export default router;
