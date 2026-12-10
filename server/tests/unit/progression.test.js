import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_RANKS, xpRequiredForLevel } from '../../src/config/progression.js';
import {
  applyXpToLevelState,
  calculateOverallPower,
  calculateQuestRewards,
  evaluateRankEligibility,
} from '../../src/services/progressionEngine.js';

test('xpRequiredForLevel scales monotonically', () => {
  const l1 = xpRequiredForLevel(1);
  const l5 = xpRequiredForLevel(5);
  const l20 = xpRequiredForLevel(20);
  assert.ok(l1 > 0);
  assert.ok(l5 > l1);
  assert.ok(l20 > l5);
});

test('calculateQuestRewards applies duration, streak, and anti-farm soft cap', () => {
  const normal = calculateQuestRewards({
    difficulty: 'normal',
    estimatedMinutes: 30,
    actualMinutes: 35,
    qualityRating: 4,
    streakDays: 5,
    dailyCompletedCount: 2,
    dailyXpSoFar: 150,
    statWeights: { focus: 0.6, discipline: 0.4 },
    currentStats: { focus: 12, discipline: 14 },
  });

  const capped = calculateQuestRewards({
    difficulty: 'normal',
    estimatedMinutes: 30,
    actualMinutes: 35,
    qualityRating: 4,
    streakDays: 5,
    dailyCompletedCount: 15,
    dailyXpSoFar: 2000,
    statWeights: { focus: 0.6, discipline: 0.4 },
    currentStats: { focus: 12, discipline: 14 },
  });

  assert.ok(normal.xpEarned > capped.xpEarned, 'Anti-farm cap should reduce marginal XP');
  assert.ok(normal.statDeltas.focus > 0);
  assert.ok(normal.statDeltas.discipline > 0);
  assert.equal(capped.explanation.antiFarmMultiplier, 0.5);
});

test('applyXpToLevelState handles multi-level advancement cleanly', () => {
  const req1 = xpRequiredForLevel(1);
  const req2 = xpRequiredForLevel(2);
  const res = applyXpToLevelState(1, 0, 0, req1 + req2 + 25);

  assert.equal(res.level, 3);
  assert.equal(res.levelsGained, 2);
  assert.equal(res.currentXp, 25);
  assert.equal(res.statPointsGained, 6);
  assert.equal(res.skillPointsGained, 1);
});

test('evaluateRankEligibility enforces multi-criteria gates beyond XP/level alone', () => {
  const dbRanks = DEFAULT_RANKS.map((r) => ({
    ...r,
    tier_order: r.tierOrder,
    min_level: r.minLevel,
    min_total_stats: r.minTotalStats,
    min_milestones: r.minMilestones,
    min_bosses: r.minBosses,
    min_streak: r.minStreak,
  }));

  // High level alone without milestones or streak stays E-Rank
  const grindOnly = evaluateRankEligibility(dbRanks, {
    level: 25,
    totalStats: 200,
    milestonesCompleted: 0,
    bossesDefeated: 0,
    longestStreak: 1,
  });
  assert.equal(grindOnly.code, 'E');

  // Balanced progression unlocks C-Rank
  const balanced = evaluateRankEligibility(dbRanks, {
    level: 14,
    totalStats: 190,
    milestonesCompleted: 4,
    bossesDefeated: 1,
    longestStreak: 10,
  });
  assert.equal(balanced.code, 'C');
});

test('calculateOverallPower reflects level, stats, gear, shadows, and bosses', () => {
  const low = calculateOverallPower({ level: 1, stats: { strength: 10 } });
  const high = calculateOverallPower({
    level: 10,
    stats: { strength: 25, intelligence: 25 },
    equipmentBonusTotal: 15,
    shadowPower: 240,
    bossesDefeated: 2,
  });
  assert.ok(high > low * 3);
});
