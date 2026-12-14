import os from 'os';
import { createApp } from './app.js';
import { pool } from './config/database.js';
import { env, validateRuntimeEnvironment } from './config/env.js';
import { startPushNotificationScheduler } from './services/pushNotificationService.js';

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
    validateRuntimeEnvironment();
  } catch (err) {
    console.error('[BOOT] Startup configuration/database initialization failed:', err.message);
    process.exit(1);
    return;
  }
  const fastDev = env.nodeEnv === 'development' && process.argv.includes('--fast-dev');
  if (fastDev) {
    console.log('[BOOT] Fast dev start: skipped reset check, migrations, and catalog seeding.');
    console.log('[BOOT] Run `npm --prefix server run migrate` or `npm --prefix server run seed` when needed.');
  } else {
    try {
      console.log('[BOOT] Checking database startup state...');
      const { resetDatabaseOnce } = await import('./db/resetOnStartup.js');
      const resetPerformed = await resetDatabaseOnce();
      if (!resetPerformed) {
        console.log('[BOOT] Applying pending migrations...');
        const { runMigrations } = await import('./db/migrate.js');
        const appliedMigrations = await runMigrations();
        console.log(`[BOOT] Migrations complete (${appliedMigrations.length} newly applied).`);
        console.log('[BOOT] Seeding system catalogs...');
        const { runSeeds } = await import('./db/seed.js');
        await runSeeds();
        console.log('[BOOT] System catalogs ready.');
      }
    } catch (err) {
      console.error('[BOOT] Startup configuration/database initialization failed:', err.message);
      process.exit(1);
    }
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
  const stopPushScheduler = startPushNotificationScheduler();
  server.on('error', (err) => {
    console.error(`[SHADOW SYSTEM API] Failed to listen on port ${env.port}:`, err.message);
    process.exitCode = 1;
  });

  const shutdown = async () => {
    console.log('[SHADOW SYSTEM API] Shutting down gracefully...');
    stopPushScheduler();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
