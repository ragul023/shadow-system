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
    const { from, to } = req.query;
    const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!isDate(from) || !isDate(to) || new Date(`${to}T00:00:00Z`) <= new Date(`${from}T00:00:00Z`)) {
      return res.status(400).json({ ok: false, error: { code: 'INVALID_DATE_RANGE', message: 'Provide a valid weekly date range.' } });
    }

    const { rows } = await query(
      `SELECT * FROM (
        SELECT dr.completed_at AS happened_at, 'realm'::text AS event_type,
               COALESCE(d.name, 'Soul Realm') AS title,
               COALESCE(wr.name, d.name, 'Soul Realm') AS context,
               dr.id::text AS reference_id
        FROM dungeon_runs dr
        LEFT JOIN dungeons d ON d.id = dr.dungeon_id
        LEFT JOIN world_regions wr ON wr.id = dr.region_id
        WHERE dr.user_id = $1 AND dr.status = 'completed' AND dr.completed_at IS NOT NULL
          AND (dr.completed_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (dr.completed_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

        UNION ALL
        SELECT bv.defeated_at, 'boss', b.name, COALESCE(d.name, b.title, 'Hollow Incursion'), b.code
        FROM boss_victories bv
        JOIN boss_encounters b ON b.id = bv.boss_id
        LEFT JOIN dungeons d ON d.id = b.dungeon_id
        WHERE bv.user_id = $1
          AND (bv.defeated_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (bv.defeated_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

        UNION ALL
        SELECT pc.claimed_at, 'rank', COALESCE(hr.name, pc.rank_code), COALESCE(hr.title, 'Soul Reaper Progression'), pc.rank_code
        FROM progression_claims pc
        LEFT JOIN hunter_ranks hr ON hr.code = pc.rank_code
        WHERE pc.user_id = $1
          AND (pc.claimed_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (pc.claimed_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

        UNION ALL
        SELECT ui.acquired_at, 'zanpakuto', ii.name, COALESCE(ii.set_name, 'Zanpakuto Collection'), ii.code
        FROM user_inventory ui
        JOIN inventory_items ii ON ii.id = ui.item_id
        WHERE ui.user_id = $1 AND ii.slot_code = 'zanpakuto'
          AND (ui.acquired_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (ui.acquired_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

        UNION ALL
        SELECT gm.completed_at, 'milestone', gm.title, g.title, gm.id::text
        FROM goal_milestones gm JOIN goals g ON g.id = gm.goal_id
        WHERE gm.user_id = $1 AND gm.is_completed = TRUE AND gm.completed_at IS NOT NULL
          AND (gm.completed_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (gm.completed_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

        UNION ALL
        SELECT cc.completed_at, 'campaign', cc.title, c.title, cc.id::text
        FROM campaign_chapters cc JOIN campaigns c ON c.id = cc.campaign_id
        WHERE cc.user_id = $1 AND cc.status = 'completed' AND cc.completed_at IS NOT NULL
          AND (cc.completed_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (cc.completed_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

        UNION ALL
        SELECT p.completed_at, 'project', p.title, COALESCE(c.title, 'Projects'), p.id::text
        FROM projects p LEFT JOIN campaigns c ON c.id = p.campaign_id
        WHERE p.user_id = $1 AND p.status = 'completed' AND p.completed_at IS NOT NULL
          AND (p.completed_at AT TIME ZONE 'Asia/Kolkata')::date >= $2::date
          AND (p.completed_at AT TIME ZONE 'Asia/Kolkata')::date < $3::date

      ) events
      ORDER BY happened_at ASC`,
      [req.auth.userId, from, to]
    );

    return ok(res, { events: rows });
  })
);

export default router;
