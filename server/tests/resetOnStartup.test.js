import assert from 'node:assert/strict';
import test from 'node:test';
import { resetDatabaseOnce } from '../src/db/resetOnStartup.js';

function createPool() {
  const completedTokens = new Set();
  const queries = [];
  return {
    queries,
    completedTokens,
    async connect() {
      return {
        async query(sql, params = []) {
          queries.push(sql);
          if (sql.startsWith('SELECT 1 FROM shadow_system_control.database_resets')) {
            return { rows: completedTokens.has(params[0]) ? [{ '?column?': 1 }] : [] };
          }
          if (sql.startsWith('INSERT INTO shadow_system_control.database_resets')) {
            completedTokens.add(params[0]);
          }
          return { rows: [] };
        },
        release() {},
      };
    },
  };
}

test('one reset token initializes once and is not repeated on later startups', async () => {
  const fakePool = createPool();
  const initialized = [];
  const dependencies = {
    pool: fakePool,
    initializeSystem: async (options) => initialized.push(options),
  };
  const token = 'fresh-random-reset-token-with-at-least-32-chars';

  assert.equal(await resetDatabaseOnce(token, dependencies), true);
  assert.equal(await resetDatabaseOnce(token, dependencies), false);
  assert.equal(initialized.length, 1);
  assert.equal(initialized[0].reset, true);
  assert.ok(fakePool.queries.some((sql) => sql.includes('CREATE SCHEMA IF NOT EXISTS shadow_system_control')));
});

test('a different reset token explicitly requests another reset', async () => {
  const fakePool = createPool();
  let resetCount = 0;
  const dependencies = {
    pool: fakePool,
    initializeSystem: async () => {
      resetCount += 1;
    },
  };

  assert.equal(await resetDatabaseOnce('first-token-with-more-than-32-characters', dependencies), true);
  assert.equal(await resetDatabaseOnce('second-token-with-more-than-32-characters', dependencies), true);
  assert.equal(resetCount, 2);
});

test('reset token must be at least 32 characters', async () => {
  await assert.rejects(resetDatabaseOnce('too-short'), /DB_RESET_TOKEN must contain at least 32 characters/);
});
