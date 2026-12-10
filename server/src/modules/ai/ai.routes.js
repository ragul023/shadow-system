import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../config/database.js';
import { env } from '../../config/env.js';
import { DIFFICULTY_CONFIG } from '../../config/progression.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { aiLimiter } from '../../middleware/rateLimiter.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError, asyncHandler, ok } from '../../utils/http.js';
import { generateMentorResponse } from './aiProvider.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/status',
  (_req, res) => {
    return ok(res, {
      provider: env.aiApiKey ? env.aiProvider : 'deterministic',
      externalAiConfigured: Boolean(env.aiApiKey && env.aiProvider !== 'none'),
    });
  }
);

router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const { rows: convs } = await query(
      `SELECT * FROM ai_conversations WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 20`,
      [req.auth.userId]
    );
    const { rows: msgs } = await query(
      `SELECT * FROM ai_messages WHERE user_id = $1 ORDER BY created_at ASC LIMIT 100`,
      [req.auth.userId]
    );
    return ok(res, { conversations: convs, messages: msgs });
  })
);

router.post(
  '/chat',
  aiLimiter,
  validateBody(
    z.object({
      mode: z.enum(['mentor', 'planner', 'quest_generator', 'analyst']).default('mentor'),
      prompt: z.string().min(2).max(2000),
      conversationId: z.string().uuid().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const { mode, prompt, conversationId } = req.body;

    const { rows: hunterRows } = await query(
      `SELECT hp.*, hs.*
       FROM hunter_profiles hp
       JOIN hunter_stats hs ON hs.hunter_id = hp.id
       WHERE hp.user_id = $1`,
      [userId]
    );
    const { rows: catRows } = await query(
      `SELECT lc.name, COUNT(q.id) FILTER (WHERE q.status = 'completed')::int AS done
       FROM life_categories lc
       LEFT JOIN quests q ON q.category_id = lc.id AND q.user_id = $1
       WHERE lc.user_id = $1 AND lc.is_archived = FALSE
       GROUP BY lc.name
       ORDER BY done ASC`,
      [userId]
    );
    const { rows: qCounts } = await query(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('available','active','in_progress'))::int AS active_cnt,
         COUNT(*) FILTER (WHERE status IN ('failed','recovery_required'))::int AS overdue_cnt
       FROM quests WHERE user_id = $1 AND is_archived = FALSE`,
      [userId]
    );

    const context = {
      hunter: hunterRows[0],
      stats: hunterRows[0],
      neglectedCategories: catRows.filter((c) => c.done === 0).map((c) => c.name),
      activeQuestCount: qCounts[0]?.active_cnt || 0,
      overdueCount: qCounts[0]?.overdue_cnt || 0,
    };

    const aiResult = await generateMentorResponse({ mode, prompt, context });

    const saved = await withTransaction(async (client) => {
      let convId = conversationId;
      if (!convId) {
        const { rows: cRows } = await client.query(
          `INSERT INTO ai_conversations (user_id, title, mode)
           VALUES ($1, $2, $3) RETURNING id`,
          [userId, prompt.slice(0, 80), mode]
        );
        convId = cRows[0].id;
      }

      await client.query(
        `INSERT INTO ai_messages (conversation_id, user_id, role, content)
         VALUES ($1,$2,'user',$3)`,
        [convId, userId, prompt]
      );

      const hasSuggestions = aiResult.suggestedActions.length > 0;
      const { rows: msgRows } = await client.query(
        `INSERT INTO ai_messages (
           conversation_id, user_id, role, content, suggested_actions, suggestion_status, provider
         ) VALUES ($1,$2,'assistant',$3,$4,$5,$6) RETURNING *`,
        [
          convId,
          userId,
          aiResult.reply,
          JSON.stringify(aiResult.suggestedActions),
          hasSuggestions ? 'pending_approval' : 'none',
          aiResult.provider,
        ]
      );
      return msgRows[0];
    });

    return ok(res, saved);
  })
);

router.post(
  '/suggestions/:messageId/approve',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const createdQuests = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT * FROM ai_messages WHERE id = $1 AND user_id = $2 FOR UPDATE`,
        [req.params.messageId, userId]
      );
      const msg = rows[0];
      if (!msg) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'AI message not found.');
      if (msg.suggestion_status !== 'pending_approval') {
        throw new AppError(409, 'ALREADY_PROCESSED', 'Suggestions already processed.');
      }

      const inserted = [];
      for (const act of msg.suggested_actions || []) {
        if (act.type === 'create_quest') {
          const diff = DIFFICULTY_CONFIG[act.difficulty || 'normal'] || DIFFICULTY_CONFIG.normal;
          const { rows: qRows } = await client.query(
            `INSERT INTO quests (
               user_id, source_type, quest_type, name, description, difficulty,
               status, estimated_minutes, xp_reward, currency_reward, stat_rewards
             ) VALUES ($1,'ai',$2,$3,$4,$5,'available',$6,$7,$8,$9) RETURNING *`,
            [
              userId,
              act.questType || 'side',
              act.name,
              act.description || '',
              act.difficulty || 'normal',
              act.estimatedMinutes || 30,
              diff.xpBase,
              diff.currencyBase,
              JSON.stringify(act.statRewards || { discipline: 0.5, focus: 0.5 }),
            ]
          );
          inserted.push(qRows[0]);
        }
      }

      await client.query(
        `UPDATE ai_messages SET suggestion_status = 'approved' WHERE id = $1`,
        [msg.id]
      );
      return inserted;
    });

    return ok(res, { approved: true, createdQuests });
  })
);

router.post(
  '/suggestions/:messageId/dismiss',
  asyncHandler(async (req, res) => {
    await query(
      `UPDATE ai_messages SET suggestion_status = 'dismissed'
       WHERE id = $1 AND user_id = $2`,
      [req.params.messageId, req.auth.userId]
    );
    return ok(res, { dismissed: true });
  })
);

export default router;
