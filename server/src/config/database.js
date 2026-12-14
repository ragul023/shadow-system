import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.databaseUrl,
  options: '-c timezone=UTC',
  ssl: env.pgSsl ? { rejectUnauthorized: false } : false,
  // Keep local and hosted API instances from exhausting a hosted Postgres
  // connection allowance when each request fans out into parallel queries.
  max: Math.min(Math.max(Number(process.env.PG_POOL_MAX) || 8, 1), 20),
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 15000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

// node-postgres emits errors from idle pooled clients on the pool. Without a
// listener, a transient socket reset becomes an uncaught EventEmitter error.
pool.on('error', (error) => {
  console.error(`[DB] Idle pooled connection error: ${error.message}`);
});

// pg-pool removes its idle error listener while a client is checked out.
// Keep a separate listener for that active period so ECONNRESET rejects the
// request instead of escaping as an unhandled EventEmitter error in Node.
const clientsWithActiveErrorHandler = new WeakSet();
pool.on('acquire', (client) => {
  if (clientsWithActiveErrorHandler.has(client)) return;
  clientsWithActiveErrorHandler.add(client);
  client.on('error', (error) => {
    console.error(`[DB] Checked-out connection error: ${error.message}`);
  });
});

/**
 * Execute a parameterized SQL query against the pool.
 */
export const query = (text, params = []) => pool.query(text, params);

/**
 * Run a callback inside an ACID PostgreSQL transaction.
 * Automatically rolls back on error and releases the client.
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}
