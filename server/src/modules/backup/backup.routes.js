import express from 'express';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { asyncHandler, ok } from '../../utils/http.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.get(
  '/export.json',
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const [hunter, stats, categories, goals, campaigns, quests, habits, xpTx, inventory, army] =
      await Promise.all([
        query('SELECT * FROM hunter_profiles WHERE user_id = $1', [userId]),
        query(
          `SELECT hs.* FROM hunter_stats hs JOIN hunter_profiles hp ON hp.id = hs.hunter_id WHERE hp.user_id = $1`,
          [userId]
        ),
        query('SELECT * FROM life_categories WHERE user_id = $1', [userId]),
        query('SELECT * FROM goals WHERE user_id = $1', [userId]),
        query('SELECT * FROM campaigns WHERE user_id = $1', [userId]),
        query('SELECT * FROM quests WHERE user_id = $1', [userId]),
        query('SELECT * FROM habits WHERE user_id = $1', [userId]),
        query('SELECT * FROM xp_transactions WHERE user_id = $1 ORDER BY created_at DESC', [userId]),
        query('SELECT * FROM user_inventory WHERE user_id = $1', [userId]),
        query('SELECT * FROM user_shadow_army WHERE user_id = $1', [userId]),
      ]);

    const bundle = {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      hunter: hunter.rows[0],
      stats: stats.rows[0],
      categories: categories.rows,
      goals: goals.rows,
      campaigns: campaigns.rows,
      quests: quests.rows,
      habits: habits.rows,
      xpTransactions: xpTx.rows,
      inventory: inventory.rows,
      shadowArmy: army.rows,
    };

    res.setHeader('Content-Disposition', 'attachment; filename="shadow-system-backup.json"');
    return ok(res, bundle);
  })
);

router.get(
  '/export.csv',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT id, name, quest_type, difficulty, status, xp_reward, actual_minutes, completed_at, created_at
       FROM quests WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.auth.userId]
    );
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = 'id,name,quest_type,difficulty,status,xp_reward,actual_minutes,completed_at,created_at';
    const lines = rows.map((r) =>
      [
        r.id,
        r.name,
        r.quest_type,
        r.difficulty,
        r.status,
        r.xp_reward,
        r.actual_minutes,
        r.completed_at ? new Date(r.completed_at).toISOString() : '',
        new Date(r.created_at).toISOString(),
      ]
        .map(esc)
        .join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shadow-system-quests.csv"');
    return res.send([header, ...lines].join('\n'));
  })
);

export default router;
