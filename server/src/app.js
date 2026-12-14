import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';

import achievementsRoutes from './modules/achievements/achievements.routes.js';
import activityCalendarRoutes from './modules/activityCalendar/activityCalendar.routes.js';
import activitiesRoutes from './modules/activities/activities.routes.js';
import aiRoutes from './modules/ai/ai.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import armyRoutes from './modules/army/army.routes.js';
import assetsRoutes from './modules/assets/assets.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import backupRoutes from './modules/backup/backup.routes.js';
import bossesRoutes from './modules/bosses/bosses.routes.js';
import campaignsRoutes from './modules/campaigns/campaigns.routes.js';
import categoriesRoutes from './modules/categories/categories.routes.js';
import dungeonsRoutes from './modules/dungeons/dungeons.routes.js';
import equipmentRoutes from './modules/equipment/equipment.routes.js';
import goalsRoutes from './modules/goals/goals.routes.js';
import habitsRoutes from './modules/habits/habits.routes.js';
import hunterRoutes from './modules/hunter/hunter.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import japaneseRoutes from './modules/japanese/japanese.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import profileRoutes from './modules/profile/profile.routes.js';
import projectsRoutes from './modules/projects/projects.routes.js';
import questsRoutes from './modules/quests/quests.routes.js';
import ranksRoutes from './modules/ranks/ranks.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import statsRoutes from './modules/stats/stats.routes.js';
import syncRoutes from './modules/sync/sync.routes.js';
import worldRoutes from './modules/world/world.routes.js';

const LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|[a-zA-Z0-9-]+\.local)(:\d{1,5})?$/;

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (
    origin === env.clientOrigin ||
    (env.renderExternalUrl && origin === env.renderExternalUrl) ||
    env.corsOrigins.includes(origin)
  ) {
    return true;
  }
  if (env.allowLanOrigins && LAN_ORIGIN_REGEX.test(origin)) {
    return true;
  }
  return false;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../../client/dist');

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", 'https:'],
          mediaSrc: ["'self'", 'data:', 'blob:'],
        },
      },
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by Shadow System CORS policy.`));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, system: 'SHADOW_SYSTEM', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/hunter', hunterRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/ranks', ranksRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/goals', goalsRoutes);
  app.use('/api/campaigns', campaignsRoutes);
  app.use('/api/projects', projectsRoutes);
  app.use('/api/quests', questsRoutes);
  app.use('/api/habits', habitsRoutes);
  app.use('/api/activities', activitiesRoutes);
  app.use('/api/dungeons', dungeonsRoutes);
  app.use('/api/bosses', bossesRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/japanese', japaneseRoutes);
  app.use('/api/equipment', equipmentRoutes);
  app.use('/api/army', armyRoutes);
  app.use('/api/world', worldRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/activity-calendar', activityCalendarRoutes);
  app.use('/api/achievements', achievementsRoutes);
  app.use('/api/assets', assetsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/sync', syncRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/backup', backupRoutes);

  // Serve built React frontend in single-service deployments (e.g. Render)
  const clientIndex = path.join(CLIENT_DIST_DIR, 'index.html');
  if (fs.existsSync(clientIndex)) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      return res.sendFile(clientIndex);
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
