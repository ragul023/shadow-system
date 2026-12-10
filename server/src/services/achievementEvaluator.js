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
    if (c.questsCompleted && hunter.total_quests_completed < c.questsCompleted) met = false;
    if (c.streakDays && hunter.longest_streak < c.streakDays) met = false;
    if (c.bossesDefeated && hunter.total_bosses_defeated < c.bossesDefeated) met = false;
    if (c.minRankOrder && (hunter.rank_order || 1) < c.minRankOrder) met = false;
    if (c.shadowCount && shadowCount < c.shadowCount) met = false;

    if (!met) continue;

    await client.query(
      `INSERT INTO achievement_unlocks (user_id, achievement_id)
       VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, ach.id]
    );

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
        JSON.stringify({ achievementCode: ach.code }),
      ]
    );
    newlyUnlocked.push(ach);
  }

  return newlyUnlocked;
}
