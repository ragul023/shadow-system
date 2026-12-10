import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, withTransaction } from '../config/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

export async function runMigrations() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = (await fs.readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const { rows: appliedRows } = await pool.query(
    'SELECT filename FROM schema_migrations'
  );
  const applied = new Set(appliedRows.map((r) => r.filename));

  const newlyApplied = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [file]
      );
    });
    newlyApplied.push(file);
  }
  return newlyApplied;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then((applied) => {
      console.log(
        applied.length
          ? `[MIGRATE] Applied: ${applied.join(', ')}`
          : '[MIGRATE] Schema is already up to date.'
      );
      return pool.end();
    })
    .catch((err) => {
      console.error('[MIGRATE] Failed:', err);
      process.exit(1);
    });
}
