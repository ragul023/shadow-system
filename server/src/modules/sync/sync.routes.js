import express from 'express';
import { z } from 'zod';
import { withTransaction } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { validateBody } from '../../middleware/validate.js';
import { calculateQuestRewards, grantProgressionRewards } from '../../services/progressionEngine.js';
import { asyncHandler, ok } from '../../utils/http.js';
import { assertOwnedRealm } from '../../services/realmAccess.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

router.post(
  '/batch',
  validateBody(
    z.object({
      operations: z.array(
        z.object({
          clientMutationId: z.string().min(4).max(128),
          entityType: z.enum(['quest', 'habit']),
          entityId: z.string().uuid().optional(),
          action: z.enum(['complete_quest', 'create_quest', 'update_quest', 'habit_checkin']),
          payload: z.record(z.any()).default({}),
          clientTimestamp: z.string(),
        })
      ),
    })
  ),
  asyncHandler(async (req, res) => {
    const userId = req.auth.userId;
    const results = [];

    for (const op of req.body.operations) {
      const outcome = await withTransaction(async (client) => {
        const { rows: seen } = await client.query(
          `SELECT status FROM sync_operations WHERE user_id = $1 AND client_mutation_id = $2`,
          [userId, op.clientMutationId]
        );
        if (seen.length > 0) {
          return { clientMutationId: op.clientMutationId, status: 'duplicate_skipped' };
        }

        let syncStatus = 'applied';
        let conflictReason = null;

        if (op.action === 'create_quest') {
          const regionId = await assertOwnedRealm(client, userId, op.payload.regionId || null);
          await client.query(
            `INSERT INTO quests (user_id, category_id, region_id, source_type, quest_type, name, description, difficulty, due_date, reminder_minutes, estimated_minutes, client_updated_at)
             VALUES ($1,$2,$3,'user',$4,$5,$6,$7,$8,$9,$10,$11)`,
            [
              userId,
              op.payload.categoryId || null,
              regionId,
              op.payload.questType || 'side',
              op.payload.name || 'Offline Quest',
              op.payload.description || '',
              op.payload.difficulty || 'normal',
              op.payload.dueDate || null,
              op.payload.dueDate ? Number(op.payload.reminderMinutes ?? 5) : null,
              op.payload.estimatedMinutes || 30,
              op.clientTimestamp,
            ]
          );
        } else if (op.action === 'update_quest' && op.entityId) {
          const { rows: qRows } = await client.query(
            'SELECT updated_at FROM quests WHERE id = $1 AND user_id = $2 FOR UPDATE',
            [op.entityId, userId]
          );
          const q = qRows[0];
          if (!q) {
            syncStatus = 'rejected';
            conflictReason = 'Quest no longer exists on server.';
          } else if (new Date(q.updated_at) > new Date(op.clientTimestamp)) {
            syncStatus = 'conflict';
            conflictReason = 'Cloud record is newer than local offline edit.';
          } else {
            await client.query(
              `UPDATE quests SET
                 name = COALESCE($3, name),
                 status = COALESCE($4, status),
                 progress_pct = COALESCE($5, progress_pct),
                 updated_at = NOW()
               WHERE id = $1 AND user_id = $2`,
              [
                op.entityId,
                userId,
                op.payload.name ?? null,
                op.payload.status ?? null,
                op.payload.progressPct ?? null,
              ]
            );
          }
        } else if (op.action === 'complete_quest' && op.entityId) {
          const { rows: qRows } = await client.query(
            'SELECT * FROM quests WHERE id = $1 AND user_id = $2 FOR UPDATE',
            [op.entityId, userId]
          );
          const quest = qRows[0];
          if (!quest) {
            syncStatus = 'rejected';
            conflictReason = 'Quest not found.';
          } else if (quest.status === 'completed') {
            syncStatus = 'conflict';
            conflictReason = 'Quest already completed in cloud.';
          } else {
            const calc = calculateQuestRewards({
              difficulty: quest.difficulty,
              estimatedMinutes: quest.estimated_minutes,
              actualMinutes: op.payload.actualMinutes || 0,
              statWeights: quest.stat_rewards,
            });
            await grantProgressionRewards(client, {
              userId,
              xpAmount: calc.xpEarned,
              goldAmount: calc.currencyEarned,
              statDeltas: calc.statDeltas,
              sourceType: 'quest_sync',
              sourceId: quest.id,
              regionId: quest.region_id,
              idempotencyKey: `sync:${op.clientMutationId}`,
              reason: `Offline sync completion: ${quest.name}`,
              incrementQuestCount: true,
            });
            await client.query(
              `UPDATE quests SET status = 'completed', progress_pct = 100, completed_at = NOW() WHERE id = $1`,
              [quest.id]
            );
          }
        }

        await client.query(
          `INSERT INTO sync_operations (user_id, client_mutation_id, entity_type, entity_id, action, status, conflict_reason, client_timestamp)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            userId,
            op.clientMutationId,
            op.entityType,
            op.entityId || null,
            op.action,
            syncStatus,
            conflictReason,
            op.clientTimestamp,
          ]
        );

        return { clientMutationId: op.clientMutationId, status: syncStatus, conflictReason };
      });
      results.push(outcome);
    }

    return ok(res, { processed: results, serverTime: new Date().toISOString() });
  })
);

export default router;
