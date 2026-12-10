import assert from 'node:assert/strict';
import test from 'node:test';
import { bootstrapConfiguredOwner } from '../src/db/bootstrapOwner.js';

function createDependencies({ existingUser = false } = {}) {
  const calls = [];
  const dependencies = {
    calls,
    withTransaction: (callback) =>
      callback({
        async query(sql, params = []) {
          calls.push({ sql, params });
          if (sql.startsWith('SELECT id FROM users')) {
            return { rows: existingUser ? [{ id: 'existing-id' }] : [] };
          }
          if (sql.startsWith('INSERT INTO users')) {
            return {
              rows: [
                {
                  id: 'new-id',
                  email: params[0],
                  password_hash: params[1],
                  is_owner: true,
                },
              ],
            };
          }
          return { rows: [] };
        },
      }),
    hashPassword: async (password) => `hashed:${password}`,
    bootstrapHunterAccount: async (...args) => {
      calls.push({ bootstrap: args });
      return { hunter_name: args[2] };
    },
  };
  return dependencies;
}

test('configured owner is created and Hunter data bootstrapped on first initialization', async () => {
  const dependencies = createDependencies();
  const created = await bootstrapConfiguredOwner(
    {
      ownerEmail: 'Hunter@Example.com',
      ownerPassword: 'a-strong-test-password',
      ownerName: 'Sung Jinwoo',
    },
    dependencies
  );

  assert.equal(created, true);
  assert.ok(dependencies.calls.some((call) => call.sql?.startsWith('INSERT INTO users')));
  const bootstrap = dependencies.calls.find((call) => call.bootstrap);
  assert.equal(bootstrap.bootstrap[1].email, 'hunter@example.com');
  assert.equal(bootstrap.bootstrap[2], 'Sung Jinwoo');
});

test('existing owner is preserved on subsequent server starts', async () => {
  const dependencies = createDependencies({ existingUser: true });
  const created = await bootstrapConfiguredOwner(
    {
      ownerEmail: 'owner@example.com',
      ownerPassword: 'a-strong-test-password',
    },
    dependencies
  );

  assert.equal(created, false);
  assert.equal(dependencies.calls.some((call) => call.sql?.startsWith('INSERT INTO users')), false);
  assert.equal(dependencies.calls.some((call) => call.bootstrap), false);
});

test('password bootstrap requires a valid email and strong password', async () => {
  await assert.rejects(
    bootstrapConfiguredOwner({ ownerEmail: '', ownerPassword: 'a-strong-test-password' }),
    /OWNER_EMAIL is required/
  );
  await assert.rejects(
    bootstrapConfiguredOwner({ ownerEmail: 'owner@example.com', ownerPassword: 'short' }),
    /OWNER_PASSWORD must be between 12 and 128 characters/
  );
});
