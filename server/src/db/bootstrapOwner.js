import { env } from '../config/env.js';
import { withTransaction } from '../config/database.js';
import { hashPassword } from '../utils/password.js';
import { bootstrapHunterAccount } from './bootstrapUser.js';

export async function bootstrapConfiguredOwner(
  {
    ownerEmail = env.ownerEmail,
    ownerPassword = env.ownerPassword,
    ownerName = env.ownerName,
  } = {},
  dependencies = {}
) {
  if (!ownerPassword) return false;
  if (!ownerEmail) {
    throw new Error('OWNER_EMAIL is required when OWNER_PASSWORD is configured.');
  }
  if (
    typeof ownerPassword !== 'string' ||
    ownerPassword.length < 12 ||
    ownerPassword.length > 128
  ) {
    throw new Error('OWNER_PASSWORD must be between 12 and 128 characters.');
  }

  const normalizedEmail = ownerEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('OWNER_EMAIL must be a valid email address.');
  }

  const runTransaction = dependencies.withTransaction || withTransaction;
  const createPasswordHash = dependencies.hashPassword || hashPassword;
  const initializeHunter = dependencies.bootstrapHunterAccount || bootstrapHunterAccount;

  return runTransaction(async (client) => {
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('shadow-owner-bootstrap-v1'))"
    );
    const { rows: existingUsers } = await client.query(
      'SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1',
      [normalizedEmail]
    );
    if (existingUsers[0]) return false;

    const passwordHash = await createPasswordHash(ownerPassword);
    const { rows: insertedUsers } = await client.query(
      `INSERT INTO users (email, password_hash, is_owner)
       VALUES ($1, $2, TRUE)
       RETURNING *`,
      [normalizedEmail, passwordHash]
    );
    await initializeHunter(client, insertedUsers[0], ownerName);
    console.log(`[BOOT] Created configured owner account "${normalizedEmail}".`);
    return true;
  });
}
