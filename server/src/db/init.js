import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../config/database.js';
import { hashPassword } from '../utils/password.js';
import { bootstrapHunterAccount } from './bootstrapUser.js';
import { runMigrations } from './migrate.js';
import { runSeeds } from './seed.js';

const { Client } = pg;

function parseArgs(argv) {
  const args = {};
  for (const raw of argv) {
    if (!raw.startsWith('--')) continue;
    const eq = raw.indexOf('=');
    if (eq === -1) {
      args[raw.slice(2)] = true;
    } else {
      args[raw.slice(2, eq)] = raw.slice(eq + 1);
    }
  }
  return args;
}

async function ensureDatabaseExists() {
  const url = new URL(env.databaseUrl);
  const dbName = url.pathname.replace(/^\//, '');
  if (!dbName || !/^[a-zA-Z0-9_]+$/.test(dbName)) return;

  try {
    await pool.query('SELECT 1');
  } catch (err) {
    if (err.code !== '3D000') throw err;
    const adminUrl = new URL(env.databaseUrl);
    adminUrl.pathname = '/postgres';
    const adminClient = new Client({
      connectionString: adminUrl.toString(),
      ssl: env.pgSsl ? { rejectUnauthorized: false } : false,
    });
    await adminClient.connect();
    try {
      await adminClient.query(`CREATE DATABASE "${dbName}"`);
      console.log(`[INIT] Created PostgreSQL database "${dbName}".`);
    } finally {
      await adminClient.end();
    }
  }
}

export async function resetDatabaseSchema() {
  await pool.query(`
    DROP SCHEMA IF EXISTS public CASCADE;
    CREATE SCHEMA public;
    GRANT ALL ON SCHEMA public TO CURRENT_USER;
  `);
  console.log('[RESET] Dropped and recreated public schema.');
}

export async function initializeSystem({
  reset = false,
  resetHunter = false,
  ownerEmail,
  ownerPassword,
  ownerName,
} = {}) {
  await ensureDatabaseExists();

  if (reset) {
    await resetDatabaseSchema();
  }

  const applied = await runMigrations();
  console.log(
    applied.length
      ? `[INIT] Applied migrations: ${applied.join(', ')}`
      : '[INIT] All database tables are already up to date.'
  );

  await runSeeds();
  console.log('[INIT] Seeded ranks, evolutions, slots, items, shadow army, achievements, and dungeons.');

  if (resetHunter && ownerEmail) {
    const normalizedEmail = ownerEmail.trim().toLowerCase();
    await withTransaction(async (client) => {
      const { rows } = await client.query(
        'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1',
        [normalizedEmail]
      );
      if (rows[0]) {
        const uid = rows[0].id;
        await client.query('DELETE FROM hunter_profiles WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM life_categories WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM world_regions WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM goals WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM campaigns WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM quests WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM habits WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM user_inventory WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM user_shadow_army WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM boss_victories WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM dungeon_runs WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM achievement_unlocks WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM notifications WHERE user_id = $1', [uid]);
        await client.query('DELETE FROM ai_conversations WHERE user_id = $1', [uid]);
        await bootstrapHunterAccount(client, rows[0], ownerName || 'Sung Jin-Woo');
        console.log(`[RESET] Reinitialized Hunter & all 8 stats to 10.00 for ${normalizedEmail}.`);
      }
    });
  }

  if (ownerEmail && ownerPassword) {
    if (ownerPassword.length < 12) {
      throw new Error('Owner password must be at least 12 characters.');
    }
    const normalizedEmail = ownerEmail.trim().toLowerCase();
    const displayName = ownerName || 'Sung Jin-Woo';
    const pwHash = await hashPassword(ownerPassword);

    await withTransaction(async (client) => {
      const { rows: existing } = await client.query(
        'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1',
        [normalizedEmail]
      );
      let user = existing[0];
      if (!user) {
        const { rows: inserted } = await client.query(
          `INSERT INTO users (email, password_hash, is_owner)
           VALUES ($1, $2, TRUE) RETURNING *`,
          [normalizedEmail, pwHash]
        );
        user = inserted[0];
      } else if (!user.password_hash) {
        await client.query(
          'UPDATE users SET password_hash = $2, is_owner = TRUE WHERE id = $1',
          [user.id, pwHash]
        );
      }

      const hunter = await bootstrapHunterAccount(client, user, displayName);
      console.log(
        `[INIT] Initialized Hunter "${hunter.hunter_name}" (${normalizedEmail}) with all 8 base stats at 10.00.`
      );
    });
  } else {
    console.log(
      '[INIT] No owner credentials supplied (--owner-email & --owner-password). Base tables & catalogs are ready; register via /auth to initialize your Hunter stats.'
    );
  }

  const { rows: tableRows } = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`
  );
  const { rows: rankRows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM hunter_ranks');
  console.log(
    `[INIT] Summary: ${tableRows[0].cnt} public tables, ${rankRows[0].cnt} hunter ranks ready.`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  initializeSystem({
    reset: Boolean(args.reset),
    resetHunter: Boolean(args['reset-hunter']),
    ownerEmail: args['owner-email'] || process.env.INIT_OWNER_EMAIL || env.ownerEmail,
    ownerPassword: args['owner-password'] || process.env.INIT_OWNER_PASSWORD || env.ownerPassword,
    ownerName: args['owner-name'] || process.env.INIT_OWNER_NAME || env.ownerName,
  })
    .then(() => pool.end())
    .catch((err) => {
      console.error('[INIT] Failed:', err.message);
      pool.end().catch(() => {});
      process.exit(1);
    });
}
