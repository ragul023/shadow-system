/**
 * Adaptive Daily System:
 * Evaluates recent consistency, missed/failed tasks, and available daily minutes
 * to build a balanced, non-overwhelming mission board with recovery options.
 */
export async function buildAdaptiveDailyBoard(client, userId) {
  const { rows: profileRows } = await client.query(
    'SELECT daily_available_minutes FROM user_profiles WHERE user_id = $1',
    [userId]
  );
  const availableMinutes = profileRows[0]?.daily_available_minutes || 120;

  const { rows: hunterRows } = await client.query(
    'SELECT current_streak FROM hunter_profiles WHERE user_id = $1',
    [userId]
  );
  const streak = hunterRows[0]?.current_streak || 0;

  const { rows: missedRows } = await client.query(
    `SELECT COUNT(*)::int AS missed_count
     FROM quests
     WHERE user_id = $1
       AND is_archived = FALSE
       AND status IN ('failed', 'recovery_required')`,
    [userId]
  );
  const missedCount = missedRows[0]?.missed_count || 0;

  // Determine adaptive load mode
  let loadMode = 'balanced';
  let maxMinutes = availableMinutes;
  let advisoryMessage = '[SYSTEM] Daily mission board calibrated to your available capacity.';

  if (missedCount >= 3) {
    loadMode = 'recovery';
    maxMinutes = Math.max(30, Math.floor(availableMinutes * 0.6));
    advisoryMessage =
      '[SYSTEM WARNING] Multiple overdue missions detected. Workload shifted to Recovery Mode—complete one anchor quest to restore momentum without penalty.';
  } else if (streak >= 7) {
    loadMode = 'ascendant';
    maxMinutes = Math.floor(availableMinutes * 1.1);
    advisoryMessage =
      '[SYSTEM] 7+ day consistency verified. Bonus high-impact challenge unlocked on your board.';
  }

  const { rows: activeQuests } = await client.query(
    `SELECT q.*, lc.name AS category_name, lc.color_hex AS category_color
     FROM quests q
     LEFT JOIN life_categories lc ON lc.id = q.category_id
     WHERE q.user_id = $1
       AND q.is_archived = FALSE
       AND q.status IN ('available', 'active', 'in_progress', 'recovery_required')
     ORDER BY
       CASE WHEN q.status = 'recovery_required' THEN 0 ELSE 1 END,
       q.priority ASC,
       q.due_date ASC NULLS LAST,
       q.created_at DESC
     LIMIT 30`,
    [userId]
  );

  let usedMinutes = 0;
  const mainMission = [];
  const secondaryMissions = [];
  const recoveryMissions = [];
  const optionalSideQuests = [];

  for (const q of activeQuests) {
    if (q.status === 'recovery_required' || q.quest_type === 'recovery') {
      recoveryMissions.push(q);
      continue;
    }
    const est = q.estimated_minutes || 30;
    if (mainMission.length === 0 && (q.quest_type === 'daily_main' || q.priority === 1)) {
      mainMission.push(q);
      usedMinutes += est;
    } else if (usedMinutes + est <= maxMinutes && secondaryMissions.length < 4) {
      secondaryMissions.push(q);
      usedMinutes += est;
    } else {
      optionalSideQuests.push(q);
    }
  }

  if (mainMission.length === 0 && secondaryMissions.length > 0) {
    mainMission.push(secondaryMissions.shift());
  }

  return {
    loadMode,
    availableMinutes,
    allocatedMinutes: usedMinutes,
    missedCount,
    advisoryMessage,
    mainMission,
    secondaryMissions,
    recoveryMissions,
    optionalSideQuests: optionalSideQuests.slice(0, 6),
  };
}
