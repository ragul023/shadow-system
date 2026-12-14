import { openDB } from 'idb';

const DB_NAME = 'shadow-system-db';
const DB_VERSION = 1;

export function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('cache')) {
        db.createObjectStore('cache', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('syncQueue')) {
        const store = db.createObjectStore('syncQueue', { keyPath: 'clientMutationId' });
        store.createIndex('createdAt', 'clientTimestamp');
      }
    },
  });
}

export async function saveLocalCache(key, value) {
  const db = await getDb();
  await db.put('cache', { key, value, updatedAt: Date.now() });
}

export async function loadLocalCache(key) {
  const db = await getDb();
  const row = await db.get('cache', key);
  return row?.value ?? null;
}

export async function deleteLocalCache(key) {
  const db = await getDb();
  await db.delete('cache', key);
}

export async function clearLocalCachePrefix(prefix) {
  const db = await getDb();
  const tx = db.transaction('cache', 'readwrite');
  const keys = await tx.store.getAllKeys();
  await Promise.all(keys
    .filter((key) => String(key).startsWith(prefix))
    .map((key) => tx.store.delete(key)));
  await tx.done;
}

export async function enqueueOfflineMutation(mutation) {
  const db = await getDb();
  const item = {
    clientMutationId:
      mutation.clientMutationId ||
      (crypto.randomUUID ? crypto.randomUUID() : `mut_${Date.now()}_${Math.random()}`),
    entityType: mutation.entityType,
    entityId: mutation.entityId,
    action: mutation.action,
    payload: mutation.payload || {},
    clientTimestamp: new Date().toISOString(),
  };
  await db.put('syncQueue', item);
  return item;
}

export async function getPendingMutations() {
  const db = await getDb();
  return db.getAll('syncQueue');
}

export async function removeMutation(clientMutationId) {
  const db = await getDb();
  await db.delete('syncQueue', clientMutationId);
}

export async function clearSyncQueue() {
  const db = await getDb();
  await db.clear('syncQueue');
}
