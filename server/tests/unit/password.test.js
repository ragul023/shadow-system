import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, verifyPassword } from '../../src/utils/password.js';

test('password hashes are salted and verify only the matching password', async () => {
  const password = 'correct horse battery staple';
  const hash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.notEqual(hash, secondHash);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword('incorrect password', hash), false);
});

test('malformed password hashes do not authenticate', async () => {
  assert.equal(await verifyPassword('password', ''), false);
  assert.equal(await verifyPassword('password', 'scrypt$1$1$1$bad$hash'), false);
});
