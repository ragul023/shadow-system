import express from 'express';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;

    const { rows: dailyXp } = await query(
      `SELECT TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
              COALESCE(SUM(amount), 0)::int AS xp
       FROM xp_transactions
       WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '30 days'
       GROUP BY 1
       ORDER BY 1 ASC`,
      [userId]
    );

    const { rows: categoryBalance } = await query(
      `SELECT lc.name, lc.color_hex,
              COUNT(q.id) FILTER (WHERE q.status = 'completed')::int AS completed,
              COUNT(q.id) FILTER (WHERE q.status != 'completed' AND q.is_archived = FALSE)::int AS pending,
              COALESCE(SUM(q.actual_minutes), 0)::int AS minutes_logged
       FROM life_categories lc
       LEFT JOIN quests q ON q.category_id = lc.id AND q.user_id = $1
       WHERE lc.user_id = $1 AND lc.is_archived = FALSE
       GROUP BY lc.id, lc.name, lc.color_hex
       ORDER BY completed DESC`,
      [userId]
    );

    const { rows: questStats } = await query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_total,
         COUNT(*) FILTER (WHERE status IN ('available','active','in_progress'))::int AS active_total,
         COUNT(*) FILTER (WHERE status IN ('failed','recovery_required'))::int AS recovery_total
       FROM quests WHERE user_id = $1 AND is_archived = FALSE`,
      [userId]
    );

    const { rows: recentTransactions } = await query(
      `SELECT * FROM xp_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 25`,
      [userId]
    );

    // Weekly Hunter Report synthesis
    const total30dXp = dailyXp.reduce((s, d) => s + d.xp, 0);
    const activeDays = dailyXp.filter((d) => d.xp > 0).length;
    const neglected = categoryBalance
      .filter((c) => c.completed === 0)
      .slice(0, 3)
      .map((c) => c.name);
    const strongest = categoryBalance[0]?.name || 'None yet';

    const report = {
      period: 'Last 30 Days Hunter Report',
      totalXpEarned: total30dXp,
      activeDays,
      strongestCategory: strongest,
      neglectedCategories: neglected,
      recommendations: [
        neglected.length
          ? `Neglected domains detected: ${neglected.join(', ')}. Schedule one low-friction quest to restore balance.`
          : 'All configured life categories show active engagement.',
        questStats[0]?.recovery_total > 0
          ? `${questStats[0].recovery_total} quest(s) need recovery attention. Use the Daily Board recovery queue.`
          : 'Zero overdue recovery debt—momentum is clean.',
      ],
    };

    return ok(res, {
      dailyXp,
      categoryBalance,
      questStats: questStats[0],
      recentTransactions,
      report,
    });
  })
);

export default router;
