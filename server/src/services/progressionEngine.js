import {
  ANTI_FARM_CONFIG,
  DIFFICULTY_CONFIG,
  STAT_KEYS,
  xpRequiredForLevel,
} from '../config/progression.js';

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Pure reward computation for a quest completion.
 * Prevents XP inflation and explains every multiplier transparently.
 */
export function calculateQuestRewards({
  difficulty = 'normal',
  estimatedMinutes = 30,
  actualMinutes = 0,
  qualityRating = 3,
  streakDays = 0,
  dailyCompletedCount = 0,
  dailyXpSoFar = 0,
  statWeights = {},
  currentStats = {},
  customXpOverride = null,
}) {
  const diff = DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.normal;
  const baseXp = customXpOverride ? Math.min(customXpOverride, diff.xpBase * 1.5) : diff.xpBase;

  let durationMultiplier = 1.0;
  if (actualMinutes > 0) {
    const ratio = actualMinutes / Math.max(estimatedMinutes || 15, 15);
    durationMultiplier = Number(clamp(ratio, 0.75, 1.35).toFixed(2));
  } else if (estimatedMinutes >= 30 && qualityRating <= 1) {
    durationMultiplier = 0.65;
  }

  const consistencyMultiplier = Number(
    (1 + Math.min(streakDays * ANTI_FARM_CONFIG.streakStepPerDay, ANTI_FARM_CONFIG.maxStreakBonus)).toFixed(2)
  );

  const qualityMultiplier = Number(clamp(0.8 + (qualityRating - 1) * 0.1, 0.8, 1.2).toFixed(2));

  let antiFarmMultiplier = 1.0;
  let antiFarmNote = 'Full reward rate';
  if (
    dailyCompletedCount >= ANTI_FARM_CONFIG.dailyFullRewardQuestLimit ||
    dailyXpSoFar >= ANTI_FARM_CONFIG.dailySoftXpCap
  ) {
    antiFarmMultiplier =
      dailyCompletedCount >= ANTI_FARM_CONFIG.dailyFullRewardQuestLimit + 6
        ? ANTI_FARM_CONFIG.softCapTier2Multiplier
        : ANTI_FARM_CONFIG.softCapTier1Multiplier;
    antiFarmNote = 'Daily soft cap active to encourage high-value milestones over grinding';
  }

  const xpEarned = Math.max(
    5,
    Math.floor(
      baseXp *
        durationMultiplier *
        consistencyMultiplier *
        qualityMultiplier *
        antiFarmMultiplier
    )
  );

  const currencyEarned = Math.max(
    2,
    Math.floor(diff.currencyBase * qualityMultiplier * antiFarmMultiplier)
  );

  // Normalize stat weights so sum <= 1.0
  const entries = Object.entries(statWeights || {}).filter(
    ([k, w]) => STAT_KEYS.includes(k) && Number(w) > 0
  );
  const weightSum = entries.reduce((acc, [, w]) => acc + Number(w), 0);
  const scale = weightSum > 1 ? 1 / weightSum : 1;

  const statDeltas = {};
  for (const [statKey, rawWeight] of entries) {
    const weight = Number(rawWeight) * scale;
    const currentVal = Number(currentStats[statKey] || 10);
    const diminishing = 1 / (1 + 0.015 * Math.max(0, currentVal - 10));
    const delta = Number(
      (
        weight *
        diff.statBase *
        qualityMultiplier *
        antiFarmMultiplier *
        diminishing
      ).toFixed(2)
    );
    if (delta > 0) statDeltas[statKey] = delta;
  }

  return {
    xpEarned,
    currencyEarned,
    statDeltas,
    explanation: {
      difficulty,
      baseXp,
      durationMultiplier,
      consistencyMultiplier,
      qualityMultiplier,
      antiFarmMultiplier,
      antiFarmNote,
    },
  };
}

/**
 * Compute level advancements from added XP.
 */
export function applyXpToLevelState(level, currentXp, totalXp, addedXp) {
  let nextLevel = Number(level) || 1;
  let nextCurrentXp = (Number(currentXp) || 0) + addedXp;
  const nextTotalXp = Math.max(0, (Number(totalXp) || 0) + addedXp);
  let levelsGained = 0;
  let statPointsGained = 0;
  let skillPointsGained = 0;

  while (nextCurrentXp >= xpRequiredForLevel(nextLevel)) {
    nextCurrentXp -= xpRequiredForLevel(nextLevel);
    nextLevel += 1;
    levelsGained += 1;
    statPointsGained += 3;
    if (nextLevel % 3 === 0) skillPointsGained += 1;
  }

  return {
    level: nextLevel,
    currentXp: nextCurrentXp,
    totalXp: nextTotalXp,
    levelsGained,
    statPointsGained,
    skillPointsGained,
    xpToNextLevel: xpRequiredForLevel(nextLevel),
  };
}

export function calculateOverallPower({
  level = 1,
  stats = {},
  equipmentBonusTotal = 0,
  shadowPower = 0,
  bossesDefeated = 0,
}) {
  const statSum = STAT_KEYS.reduce((acc, k) => acc + Number(stats[k] || 0), 0);
  return Math.floor(
    level * 25 +
      statSum * 12 +
      equipmentBonusTotal * 10 +
      shadowPower +
      bossesDefeated * 120
  );
}

/**
 * Evaluate highest rank whose multi-criteria thresholds are all met.
 */
export function evaluateRankEligibility(ranks, metrics) {
  const sorted = [...ranks].sort((a, b) => a.tier_order - b.tier_order);
  let best = sorted[0];
  for (const r of sorted) {
    const meets =
      metrics.level >= r.min_level &&
      metrics.totalStats >= Number(r.min_total_stats) &&
      metrics.milestonesCompleted >= r.min_milestones &&
      metrics.bossesDefeated >= r.min_bosses &&
      metrics.longestStreak >= r.min_streak;
    if (meets) best = r;
  }
  return best;
}

/**
 * Transactional progression updater inside an existing SQL transaction.
 */
export async function grantProgressionRewards(
  client,
  {
    userId,
    xpAmount = 0,
    goldAmount = 0,
    statDeltas = {},
    sourceType,
    sourceId = null,
    regionId = null,
    idempotencyKey = null,
    reason,
    metadata = {},
    incrementQuestCount = false,
    incrementMilestoneCount = false,
    incrementBossCount = false,
  }
) {
  if (idempotencyKey) {
    const { rows: dup } = await client.query(
      'SELECT id FROM xp_transactions WHERE idempotency_key = $1 LIMIT 1',
      [idempotencyKey]
    );
    if (dup.length > 0) {
      return { duplicate: true };
    }
  }

  const { rows: hunterRows } = await client.query(
    `SELECT hp.*, hr.tier_order AS current_rank_order, hr.code AS current_rank_code
     FROM hunter_profiles hp
     LEFT JOIN hunter_ranks hr ON hr.id = hp.current_rank_id
     WHERE hp.user_id = $1
     FOR UPDATE OF hp`,
    [userId]
  );
  const hunter = hunterRows[0];
  if (!hunter) throw new Error('Hunter profile not found');

  const { rows: statRows } = await client.query(
    'SELECT * FROM hunter_stats WHERE hunter_id = $1 FOR UPDATE',
    [hunter.id]
  );
  const stats = statRows[0];

  const { rows: equipBonuses } = await client.query(
    `SELECT ii.stat_bonuses, ui.upgrade_level
     FROM equipped_items ei
     JOIN user_inventory ui ON ui.id = ei.user_inventory_id
     JOIN inventory_items ii ON ii.id = ui.item_id
     WHERE ei.user_id = $1`,
    [userId]
  );
  let equipmentBonusTotal = 0;
  for (const row of equipBonuses) {
    const upgradeMultiplier = 1 + (row.upgrade_level || 0) * 0.15;
    for (const value of Object.values(row.stat_bonuses || {})) {
      equipmentBonusTotal += Number(value || 0) * upgradeMultiplier;
    }
  }
  // Each equipped stat point adds 1% to earned XP and Gold, up to a 50% cap.
  const rewardMultiplier = 1 + Math.min(0.5, Math.max(0, equipmentBonusTotal) * 0.01);
  const rewardedXp = Math.floor(Number(xpAmount || 0) * rewardMultiplier);
  const rewardedGold = Math.floor(Number(goldAmount || 0) * rewardMultiplier);

  const levelState = applyXpToLevelState(
    hunter.level,
    hunter.current_xp,
    hunter.total_xp,
    Math.max(0, rewardedXp)
  );
  const nextGold = Math.max(0, Number(hunter.gold) + rewardedGold);

  // Update stats and log stat_history
  const updatedStats = { ...stats };
  for (const key of STAT_KEYS) {
    const delta = Number(statDeltas[key] || 0);
    if (delta !== 0) {
      const prevVal = Number(stats[key] || 0);
      const nextVal = Math.max(0, Number((prevVal + delta).toFixed(2)));
      updatedStats[key] = nextVal;
      await client.query(
        `INSERT INTO stat_history (
           user_id, hunter_id, stat_key, delta, previous_value, new_value, source_type, source_id, reason
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [userId, hunter.id, key, delta, prevVal, nextVal, sourceType, sourceId, reason]
      );
    }
  }

  await client.query(
    `UPDATE hunter_stats SET
       strength = $2, intelligence = $3, discipline = $4, agility = $5,
       vitality = $6, wisdom = $7, focus = $8, creativity = $9, updated_at = NOW()
     WHERE hunter_id = $1`,
    [
      hunter.id,
      updatedStats.strength,
      updatedStats.intelligence,
      updatedStats.discipline,
      updatedStats.agility,
      updatedStats.vitality,
      updatedStats.wisdom,
      updatedStats.focus,
      updatedStats.creativity,
    ]
  );

  // Streak update (UTC date)
  const todayStr = new Date().toISOString().slice(0, 10);
  const lastActiveStr = hunter.last_active_date
    ? new Date(hunter.last_active_date).toISOString().slice(0, 10)
    : null;
  let currentStreak = hunter.current_streak || 0;
  if (lastActiveStr !== todayStr) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    currentStreak = lastActiveStr === yesterday ? currentStreak + 1 : 1;
  }
  const longestStreak = Math.max(hunter.longest_streak || 0, currentStreak);

  const nextQuestsCompleted =
    (hunter.total_quests_completed || 0) + (incrementQuestCount ? 1 : 0);
  const nextMilestonesCompleted =
    (hunter.total_milestones_completed || 0) + (incrementMilestoneCount ? 1 : 0);
  const nextBossesDefeated =
    (hunter.total_bosses_defeated || 0) + (incrementBossCount ? 1 : 0);

  // Equipped stat bonuses also feed overall power.
  const { rows: shadowRows } = await client.query(
    `SELECT COALESCE(SUM(ss.power_rating), 0) AS shadow_power
     FROM user_shadow_army usa
     JOIN shadow_soldiers ss ON ss.id = usa.soldier_id
     WHERE usa.user_id = $1`,
    [userId]
  );
  const shadowPower = Number(shadowRows[0]?.shadow_power || 0);

  const overallPower = calculateOverallPower({
    level: levelState.level,
    stats: updatedStats,
    equipmentBonusTotal,
    shadowPower,
    bossesDefeated: nextBossesDefeated,
  });

  // Rank evaluation
  const { rows: allRanks } = await client.query(
    'SELECT * FROM hunter_ranks ORDER BY tier_order ASC'
  );
  const totalStats = STAT_KEYS.reduce((s, k) => s + Number(updatedStats[k] || 0), 0);
  const eligibleRank = evaluateRankEligibility(allRanks, {
    level: levelState.level,
    totalStats,
    milestonesCompleted: nextMilestonesCompleted,
    bossesDefeated: nextBossesDefeated,
    longestStreak,
  });

  const rankedUp =
    eligibleRank && eligibleRank.tier_order > (hunter.current_rank_order || 1);
  const nextRankId = rankedUp ? eligibleRank.id : hunter.current_rank_id;
  const nextEvolution = rankedUp
    ? eligibleRank.evolution_stage
    : hunter.evolution_stage;

  let unlockedTitles = Array.isArray(hunter.unlocked_titles)
    ? [...hunter.unlocked_titles]
    : ['Awakened Weakest'];
  if (rankedUp && eligibleRank.title && !unlockedTitles.includes(eligibleRank.title)) {
    unlockedTitles.push(eligibleRank.title);
  }

  await client.query(
    `UPDATE hunter_profiles SET
       level = $2,
       current_xp = $3,
       total_xp = $4,
       gold = $5,
       stat_points = stat_points + $6,
       skill_points = skill_points + $7,
       current_rank_id = $8,
       evolution_stage = $9,
       overall_power = $10,
       active_title = CASE WHEN $11 THEN $12 ELSE active_title END,
       unlocked_titles = $13,
       current_streak = $14,
       longest_streak = $15,
       last_active_date = $16,
       total_quests_completed = $17,
       total_milestones_completed = $18,
       total_bosses_defeated = $19,
       pending_rank_up_cinematic = pending_rank_up_cinematic OR $11,
       updated_at = NOW()
     WHERE id = $1`,
    [
      hunter.id,
      levelState.level,
      levelState.currentXp,
      levelState.totalXp,
      nextGold,
      levelState.statPointsGained,
      levelState.skillPointsGained,
      nextRankId,
      nextEvolution,
      overallPower,
      rankedUp,
      eligibleRank?.title || hunter.active_title,
      JSON.stringify(unlockedTitles),
      currentStreak,
      longestStreak,
      todayStr,
      nextQuestsCompleted,
      nextMilestonesCompleted,
      nextBossesDefeated,
    ]
  );

  if (rewardedXp > 0) {
    await client.query(
      `INSERT INTO xp_transactions (
         user_id, hunter_id, amount, balance_after_total, source_type, source_id, idempotency_key, reason, metadata, region_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        userId,
        hunter.id,
        rewardedXp,
        levelState.totalXp,
        sourceType,
        sourceId,
        idempotencyKey,
        reason,
        JSON.stringify(metadata),
        regionId,
      ]
    );
  }

  if (rewardedGold !== 0) {
    await client.query(
      `INSERT INTO currency_transactions (
         user_id, hunter_id, amount, balance_after, source_type, source_id, idempotency_key, reason, region_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        userId,
        hunter.id,
        rewardedGold,
        nextGold,
        sourceType,
        sourceId,
        idempotencyKey ? `${idempotencyKey}:gold` : null,
        reason,
        regionId,
      ]
    );
  }

  if (rankedUp) {
    await client.query(
      `INSERT INTO hunter_evolution_history (user_id, hunter_id, evolution_stage, rank_code, title_earned)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (hunter_id, evolution_stage) DO NOTHING`,
      [userId, hunter.id, eligibleRank.evolution_stage, eligibleRank.code, eligibleRank.title]
    );

    // Unlock world regions gated by rank
    await client.query(
      `UPDATE world_regions SET is_unlocked = TRUE, unlocked_at = COALESCE(unlocked_at, NOW())
       WHERE user_id = $1 AND required_rank_order <= $2`,
      [userId, eligibleRank.tier_order]
    );

    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1,'rank_up',$2,$3,$4)`,
      [
        userId,
        `[SYSTEM] Rank Advancement: ${eligibleRank.name}`,
        `You have evolved to ${eligibleRank.name} (${eligibleRank.title}). New realms and avatar stage ${eligibleRank.evolution_stage} unlocked.`,
        JSON.stringify({ rankCode: eligibleRank.code, evolutionStage: eligibleRank.evolution_stage }),
      ]
    );
  }

  if (levelState.levelsGained > 0) {
    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1,'level_up',$2,$3,$4)`,
      [
        userId,
        `[SYSTEM] Level Up! Level ${levelState.level}`,
        `Earned +${levelState.statPointsGained} Stat Points${
          levelState.skillPointsGained ? ` and +${levelState.skillPointsGained} Skill Points` : ''
        }.`,
        JSON.stringify({ level: levelState.level }),
      ]
    );
  }

  return {
    duplicate: false,
    xpEarned: rewardedXp,
    goldEarned: rewardedGold,
    rewardMultiplier,
    statDeltas,
    levelState,
    overallPower,
    rankedUp,
    newRank: rankedUp ? eligibleRank : null,
  };
}
