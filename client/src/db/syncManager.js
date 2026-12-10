import { api } from '../services/apiClient.js';
import { getPendingMutations, removeMutation } from './indexedDb.js';

export async function flushSyncQueue() {
  if (!navigator.onLine) {
    return { synced: 0, conflicts: [] };
  }
  const pending = await getPendingMutations();
  if (!pending.length) {
    return { synced: 0, conflicts: [] };
  }

  const res = await api.post('/sync/batch', { operations: pending });
  const conflicts = [];
  let synced = 0;

  for (const item of res.processed || []) {
    if (
      item.status === 'applied' ||
      item.status === 'duplicate_skipped' ||
      item.status === 'rejected'
    ) {
      await removeMutation(item.clientMutationId);
      if (item.status === 'applied') synced += 1;
    } else if (item.status === 'conflict') {
      // Cloud wins over stale offline mutation; drop stale item and surface conflict note
      await removeMutation(item.clientMutationId);
      conflicts.push(item);
    }
  }

  return { synced, conflicts };
}
