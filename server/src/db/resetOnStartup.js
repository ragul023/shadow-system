import { createHash } from 'crypto';
import { pool } from '../config/database.js';
import { env } from '../config/env.js';
import { initializeSystem } from './init.js';

const RESET_LOCK_NAME = 'shadow-system-one-time-database-reset';

export async function resetDatabaseOnce(
  token = env.databaseResetToken,
  dependencies = {}
) {
  if (!token) return false;
  if (typeof token !== 'string' || token.length < 32) {
    throw new Error('DB_RESET_TOKEN must contain at least 32 characters.');
  }

  const dbPool = dependencies.pool || pool;
  const initialize = dependencies.initializeSystem || initializeSystem;
  const client = await dbPool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [RESET_LOCK_NAME]);
    lockAcquired = true;

    await client.query('CREATE SCHEMA IF NOT EXISTS shadow_system_control');
    await client.query(`
      CREATE TABLE IF NOT EXISTS shadow_system_control.database_resets (
        token_hash CHAR(64) PRIMARY KEY,
        completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const tokenHash = createHash('sha256').update(token).digest('hex');
    const { rows } = await client.query(
      'SELECT 1 FROM shadow_system_control.database_resets WHERE token_hash = $1',
      [tokenHash]
    );
    if (rows.length) return false;

    await initialize({
      reset: true,
      ownerEmail: env.ownerEmail,
      ownerPassword: env.ownerPassword,
      ownerName: env.ownerName,
    });

    await client.query(
      'INSERT INTO shadow_system_control.database_resets (token_hash) VALUES ($1)',
      [tokenHash]
    );
    console.warn('[BOOT] One-time database reset completed for the configured reset token.');
    return true;
  } finally {
    try {
      if (lockAcquired) {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [RESET_LOCK_NAME]);
      }
    } finally {
      client.release();
    }
  }
}
