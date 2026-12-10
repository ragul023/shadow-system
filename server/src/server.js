import os from 'os';
import { createApp } from './app.js';
import { pool } from './config/database.js';
import { env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { runSeeds } from './db/seed.js';
import { bootstrapConfiguredOwner } from './db/bootstrapOwner.js';
import { resetDatabaseOnce } from './db/resetOnStartup.js';

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(interfaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

async function start() {
  try {
    const resetPerformed = await resetDatabaseOnce();
    if (!resetPerformed) {
      await runMigrations();
      await runSeeds();
      await bootstrapConfiguredOwner();
    }
  } catch (err) {
    console.error('[BOOT] Database migration/seed failed:', err.message);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, env.host, () => {
    console.log(
      `[SHADOW SYSTEM API] Listening on http://${env.host}:${env.port} (${env.nodeEnv})`
    );
    console.log(`[SHADOW SYSTEM API] Local: http://localhost:${env.port}`);
    for (const ip of getLanAddresses()) {
      console.log(`[SHADOW SYSTEM API] LAN:   http://${ip}:${env.port}`);
    }
  });

  const shutdown = async () => {
    console.log('[SHADOW SYSTEM API] Shutting down gracefully...');
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
