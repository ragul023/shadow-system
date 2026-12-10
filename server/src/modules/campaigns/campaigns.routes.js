import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows: campaigns } = await query(
      `SELECT c.*, lc.name AS category_name, lc.color_hex AS category_color,
              g.title AS goal_title
       FROM campaigns c
       LEFT JOIN life_categories lc ON lc.id = c.category_id
       LEFT JOIN goals g ON g.id = c.goal_id
       WHERE c.user_id = $1 AND c.status != 'archived'
       ORDER BY c.created_at DESC`,
      [req.auth.userId]
    );
    const { rows: chapters } = await query(
      `SELECT * FROM campaign_chapters WHERE user_id = $1 ORDER BY chapter_number ASC`,
      [req.auth.userId]
    );
    const byCampaign = chapters.reduce((acc, ch) => {
      acc[ch.campaign_id] = acc[ch.campaign_id] || [];
      acc[ch.campaign_id].push(ch);
      return acc;
    }, {});
    return ok(
      res,
      campaigns.map((c) => ({ ...c, chapters: byCampaign[c.id] || [] }))
    );
  })
);

router.post(
  '/',
  validateBody(
    z.object({
      title: z.string().min(2).max(180),
      description: z.string().max(2000).optional(),
      goalId: z.string().uuid().nullable().optional(),
      categoryId: z.string().uuid().nullable().optional(),
      difficulty: z.enum(['normal', 'hard', 'epic', 'legendary', 'mythical']).optional(),
      dueDate: z.string().nullable().optional(),
      chapters: z
        .array(
          z.object({
            title: z.string().min(2).max(180),
            description: z.string().max(600).optional(),
            completionCondition: z.string().max(300).optional(),
          })
        )
        .optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { title, description, goalId, categoryId, difficulty, dueDate, chapters } = req.body;
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO campaigns (user_id, goal_id, category_id, title, description, difficulty, due_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [
          req.auth.userId,
          goalId || null,
          categoryId || null,
          title,
          description || '',
          difficulty || 'hard',
          dueDate || null,
        ]
      );
      const campaign = rows[0];
      const createdChapters = [];
      for (let i = 0; i < (chapters || []).length; i++) {
        const ch = chapters[i];
        const { rows: chRows } = await client.query(
          `INSERT INTO campaign_chapters (
             user_id, campaign_id, chapter_number, title, description, completion_condition, status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            req.auth.userId,
            campaign.id,
            i + 1,
            ch.title,
            ch.description || '',
            ch.completionCondition || '',
            i === 0 ? 'in_progress' : 'locked',
          ]
        );
        createdChapters.push(chRows[0]);
      }
      return { ...campaign, chapters: createdChapters };
    });
    return created(res, result);
  })
);

router.patch(
  '/chapters/:chapterId',
  validateBody(
    z.object({
      status: z.enum(['locked', 'available', 'in_progress', 'completed']),
    })
  ),
  asyncHandler(async (req, res) => {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE campaign_chapters SET
           status = $3,
           completed_at = CASE WHEN $4 THEN NOW() ELSE NULL END
         WHERE id = $1 AND user_id = $2
         RETURNING *`,
        [req.params.chapterId, req.auth.userId, req.body.status, req.body.status === 'completed']
      );
      const chapter = rows[0];
      if (!chapter) throw new AppError(404, 'CHAPTER_NOT_FOUND', 'Chapter not found.');

      if (req.body.status === 'completed') {
        await client.query(
          `UPDATE campaign_chapters SET status = 'available'
           WHERE campaign_id = $1 AND chapter_number = $2 AND status = 'locked'`,
          [chapter.campaign_id, chapter.chapter_number + 1]
        );
      }

      const { rows: allChapters } = await client.query(
        'SELECT status FROM campaign_chapters WHERE campaign_id = $1',
        [chapter.campaign_id]
      );
      const done = allChapters.filter((c) => c.status === 'completed').length;
      const pct = allChapters.length ? Math.round((done / allChapters.length) * 100) : 0;

      await client.query(
        `UPDATE campaigns SET
           progress_pct = $2,
           status = CASE WHEN $2 >= 100 THEN 'completed' ELSE status END,
           completed_at = CASE WHEN $2 >= 100 THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           updated_at = NOW()
         WHERE id = $1`,
        [chapter.campaign_id, pct]
      );

      return { chapter, campaignProgressPct: pct };
    });
    return ok(res, result);
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `UPDATE campaigns SET status = 'archived', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [req.params.id, req.auth.userId]
    );
    if (!rows[0]) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
    return ok(res, { archived: true, id: rows[0].id });
  })
);

export default router;
