import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { pool, withTransaction } from '../config/database.js';

async function main() {
  const prompt = readline.createInterface({ input, output });
  try {
    const email = (await prompt.question('Account email to reset progress for: ')).trim().toLowerCase();
    await withTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT u.id, u.email, u.is_owner, hp.id AS hunter_id, er.id AS initial_rank_id,
                er.title AS initial_title
         FROM users u
         JOIN hunter_profiles hp ON hp.user_id = u.id
         LEFT JOIN hunter_ranks er ON er.code = 'E'
         WHERE lower(u.email) = $1
         FOR UPDATE OF u, hp`,
        [email]
      );
      const account = rows[0];
      if (!account) throw new Error('Account or Hunter profile not found; nothing was changed.');
      if (!account.is_owner) throw new Error('This reset script is restricted to the owner account.');
      const answer = (await prompt.question(
        `This resets game progress for ${account.email}. It preserves login/account data, quests, habits, realms, and settings. Type RESET PROGRESS to continue: `
      )).trim();
      if (answer !== 'RESET PROGRESS') throw new Error('Cancelled; nothing was changed.');

      // Clear activity and reward history while retaining quest and habit definitions/schedules.
      for (const table of [
        'achievement_unlocks', 'boss_victories', 'progression_claims',
        'quest_completions', 'quest_progress_history', 'habit_logs',
        'xp_transactions', 'currency_transactions', 'realm_reward_allocations',
        'stat_history', 'item_upgrades', 'equipped_items', 'user_inventory',
        'user_shadow_army', 'dungeon_runs', 'activity_sessions', 'evidence_files',
        'user_reminders', 'notifications', 'push_notification_events',
        'ai_messages', 'ai_conversations', 'japanese_study_notes',
        'sync_operations', 'audit_logs',
      ]) {
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [account.id]);
      }

      await client.query(
        `DELETE FROM hunter_evolution_history WHERE user_id = $1`, [account.id]
      );
      await client.query(
        `UPDATE hunter_profiles SET
           level = 1, current_xp = 0, total_xp = 0, gold = 100,
           stat_points = 0, skill_points = 0, current_rank_id = $2,
           evolution_stage = 1, overall_power = 100,
           active_title = COALESCE($3, 'Awakened Weakest'),
           unlocked_titles = jsonb_build_array(COALESCE($3, 'Awakened Weakest')),
           current_streak = 0, longest_streak = 0, last_active_date = NULL,
           total_quests_completed = 0, total_milestones_completed = 0,
           total_bosses_defeated = 0, pending_rank_up_cinematic = FALSE,
           updated_at = NOW()
         WHERE id = $1`,
        [account.hunter_id, account.initial_rank_id, account.initial_title]
      );
      await client.query(
        `UPDATE hunter_stats SET strength=10, intelligence=10, discipline=10,
           agility=10, vitality=10, wisdom=10, focus=10, creativity=10,
           updated_at=NOW() WHERE hunter_id=$1`,
        [account.hunter_id]
      );
      await client.query(
        `INSERT INTO hunter_evolution_history(user_id,hunter_id,evolution_stage,rank_code,title_earned)
         VALUES($1,$2,1,'E',COALESCE($3,'Awakened Weakest'))`,
        [account.id, account.hunter_id, account.initial_title]
      );

      // Reset task completion state but keep each quest/habit's name, realm, rewards, and schedule.
      await client.query(
        `UPDATE quests SET status='available', progress_pct=0, actual_minutes=0,
           completed_at=NULL, completion_notes=NULL, updated_at=NOW()
         WHERE user_id=$1 AND is_archived=FALSE`, [account.id]
      );
      await client.query(
        `UPDATE habits SET current_streak=0, longest_streak=0, updated_at=NOW()
         WHERE user_id=$1`, [account.id]
      );
      await client.query(
        `UPDATE goals SET current_value=0, status='active', completed_at=NULL, updated_at=NOW()
         WHERE user_id=$1`, [account.id]
      );
      await client.query(
        `UPDATE goal_milestones SET current_value=0, is_completed=FALSE, completed_at=NULL
         WHERE user_id=$1`, [account.id]
      );
      await client.query(
        `UPDATE campaigns SET progress_pct=0, status='active', completed_at=NULL, updated_at=NOW()
         WHERE user_id=$1`, [account.id]
      );
      await client.query(
        `UPDATE campaign_chapters SET
           status=CASE WHEN chapter_number=1 THEN 'in_progress' ELSE 'locked' END,
           completed_at=NULL, operation_started_at=NULL, operation_attempts=0
         WHERE user_id=$1`, [account.id]
      );
      await client.query(
        `UPDATE campaign_missions SET is_completed=FALSE, completed_at=NULL, updated_at=NOW()
         WHERE user_id=$1`, [account.id]
      );
      await client.query(
        `UPDATE boss_encounters SET current_hp=max_hp, status='active'
         WHERE user_id=$1`, [account.id]
      );

      // Restore the two starter items so the fresh profile has its initial loadout again.
      for (const [code, slot] of [['steel_practice_dagger', 'main_weapon'], ['initiate_coat', 'outfit']]) {
        const { rows: items } = await client.query('SELECT id FROM inventory_items WHERE code=$1 LIMIT 1', [code]);
        if (!items[0]) continue;
        const { rows: inventory } = await client.query(
          `INSERT INTO user_inventory(user_id,item_id,quantity,acquired_via)
           VALUES($1,$2,1,'awakening') RETURNING id`, [account.id, items[0].id]
        );
        await client.query(
          `INSERT INTO equipped_items(user_id,slot_code,user_inventory_id)
           VALUES($1,$2,$3) ON CONFLICT(user_id,slot_code) DO UPDATE
           SET user_inventory_id=EXCLUDED.user_inventory_id,equipped_at=NOW()`,
          [account.id, slot, inventory[0].id]
        );
      }
    });
    console.log('Progress reset complete. Your account, quests, habits, realms, and settings were preserved.');
    console.log('Your rank/avatar starts at E again, progression claims are available again, and task completion history is cleared.');
  } finally {
    prompt.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`[PROGRESS RESET] ${error.message}`);
  process.exitCode = 1;
});
