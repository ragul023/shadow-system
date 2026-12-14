export async function evaluateAchievements(client, userId) {
  const { rows: hunterRows } = await client.query(
    `SELECT hp.*, hr.tier_order AS rank_order
     FROM hunter_profiles hp
     LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
     WHERE hp.user_id = $1`,
    [userId]
  );
  const hunter = hunterRows[0];
  if (!hunter) return [];

  const { rows: metricRows } = await client.query(
    `SELECT
       (SELECT COUNT(*) FROM quests WHERE user_id=$1 AND status='completed' AND is_archived=FALSE)::int AS quests_completed,
       (SELECT COUNT(*) FROM quests WHERE user_id=$1 AND status='completed' AND is_archived=FALSE AND quest_type='daily_main')::int AS daily_main_completed,
       (SELECT COUNT(*) FROM quests WHERE user_id=$1 AND status='completed' AND is_archived=FALSE AND quest_type='daily_secondary')::int AS daily_secondary_completed,
       (SELECT COUNT(*) FROM quests WHERE user_id=$1 AND status='completed' AND is_archived=FALSE AND quest_type='side')::int AS side_quests_completed,
       (SELECT COUNT(*) FROM quests WHERE user_id=$1 AND status='completed' AND is_archived=FALSE AND due_date IS NOT NULL)::int AS timed_quests_completed,
       (SELECT COUNT(*) FROM habit_logs WHERE user_id=$1)::int AS habit_checkins,
       GREATEST($2::int, COALESCE((SELECT MAX(longest_streak) FROM habits WHERE user_id=$1),0))::int AS habit_streak,
       (SELECT COUNT(*) FROM activity_sessions WHERE user_id=$1 AND status='completed')::int AS focus_sessions,
       (SELECT COALESCE(FLOOR(SUM(accumulated_seconds)/60),0) FROM activity_sessions WHERE user_id=$1 AND status='completed')::int AS focus_minutes,
       (SELECT COUNT(*) FROM goals WHERE user_id=$1 AND status='completed')::int AS goals_completed,
       (SELECT COUNT(*) FROM goal_milestones WHERE user_id=$1 AND is_completed=TRUE)::int AS milestones_completed,
       (SELECT COUNT(*) FROM campaign_missions WHERE user_id=$1 AND is_completed=TRUE)::int AS campaign_missions_completed,
       (SELECT COUNT(*) FROM campaign_chapters WHERE user_id=$1 AND status='completed')::int AS campaign_chapters_completed,
       (SELECT COUNT(*) FROM campaigns WHERE user_id=$1 AND status='completed')::int AS campaigns_completed,
       (SELECT COUNT(*) FROM dungeon_runs WHERE user_id=$1 AND status='completed')::int AS incursions_completed,
       (SELECT COUNT(*) FROM boss_victories WHERE user_id=$1)::int AS bosses_defeated,
       COALESCE($3,1)::int AS rank_order,
       (SELECT COUNT(*) FROM quests WHERE user_id=$1 AND status='completed' AND is_archived=FALSE AND region_id IS NOT NULL)::int AS realm_quests_completed,
       (SELECT COALESCE(SUM(ui.quantity),0) FROM user_inventory ui JOIN inventory_items ii ON ii.id=ui.item_id WHERE ui.user_id=$1 AND ii.slot_code='zanpakuto')::int AS zanpakutos_owned,
       (SELECT COALESCE(SUM(quantity),0) FROM user_inventory WHERE user_id=$1)::int AS store_items_owned,
       (SELECT COALESCE(SUM(GREATEST(amount,0)),0) FROM currency_transactions WHERE user_id=$1)::int AS gold_earned`,
    [userId, hunter.longest_streak || 0, hunter.rank_order || 1]
  );
  const metrics = Object.fromEntries(Object.entries(metricRows[0] || {}).map(([key, value]) => [key, Number(value || 0)]));

  const { rows: shadowCountRows } = await client.query(
    'SELECT COUNT(*)::int AS cnt FROM user_shadow_army WHERE user_id = $1',
    [userId]
  );
  const shadowCount = shadowCountRows[0]?.cnt || 0;

  const { rows: candidates } = await client.query(
    `SELECT a.*
     FROM achievements a
     WHERE NOT EXISTS (
       SELECT 1 FROM achievement_unlocks au
       WHERE au.achievement_id = a.id AND au.user_id = $1
     )`,
    [userId]
  );

  const newlyUnlocked = [];
  for (const ach of candidates) {
    const c = ach.criteria || {};
    let met = true;
    if (c.metric && (metrics[c.metric] ?? -1) < Number(c.threshold || 0)) met = false;
    if (c.questsCompleted && hunter.total_quests_completed < c.questsCompleted) met = false;
    if (c.streakDays && hunter.longest_streak < c.streakDays) met = false;
    if (c.bossesDefeated && hunter.total_bosses_defeated < c.bossesDefeated) met = false;
    if (c.minRankOrder && (hunter.rank_order || 1) < c.minRankOrder) met = false;
    if (c.shadowCount && shadowCount < c.shadowCount) met = false;

    if (!met) continue;

    const { rows: unlockRows } = await client.query(
      `INSERT INTO achievement_unlocks (user_id, achievement_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id`,
      [userId, ach.id]
    );
    if (!unlockRows.length) continue;

    if (ach.title_reward) {
      const titles = Array.isArray(hunter.unlocked_titles) ? [...hunter.unlocked_titles] : [];
      if (!titles.includes(ach.title_reward)) {
        titles.push(ach.title_reward);
        await client.query(
          'UPDATE hunter_profiles SET unlocked_titles = $2 WHERE id = $1',
          [hunter.id, JSON.stringify(titles)]
        );
        hunter.unlocked_titles = titles;
      }
    }

    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1,'achievement',$2,$3,$4)`,
      [
        userId,
        `[SYSTEM] Achievement Unlocked: ${ach.name}`,
        `${ach.description}${ach.title_reward ? ` Title earned: "${ach.title_reward}".` : ''}`,
        JSON.stringify({ achievementId: ach.id, achievementCode: ach.code, rarity: ach.rarity }),
      ]
    );
    newlyUnlocked.push(ach);
  }

  return newlyUnlocked;
}
