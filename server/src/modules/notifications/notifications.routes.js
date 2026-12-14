import express from 'express';
import { z } from 'zod';
import { query } from '../../config/database.js';
import { requireAuth } from '../../middleware/auth.js';
import { verifyCsrf } from '../../middleware/csrf.js';
import { AppError, asyncHandler, created, ok } from '../../utils/http.js';
import { env } from '../../config/env.js';
import { isWebPushConfigured, sendPushToUser } from '../../services/pushNotificationService.js';

const router = express.Router();
router.use(requireAuth, verifyCsrf);

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048).refine((value) => value.startsWith('https://'), 'Push endpoint must use HTTPS.'),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().min(1).max(256), auth: z.string().min(1).max(128) }),
}).passthrough();

router.get('/push-config', asyncHandler(async (req, res) => {
  const { rows } = await query(
    'SELECT COUNT(*)::int AS count FROM web_push_subscriptions WHERE user_id=$1',
    [req.auth.userId]
  );
  return ok(res, {
    configured: isWebPushConfigured(),
    publicKey: isWebPushConfigured() ? env.webPushPublicKey : '',
    subscriptionCount: rows[0]?.count || 0,
  });
}));

router.post('/subscriptions', asyncHandler(async (req, res) => {
  const subscription = pushSubscriptionSchema.parse(req.body);
  await query(
    `INSERT INTO web_push_subscriptions (user_id,endpoint,subscription,user_agent,last_seen_at)
     VALUES ($1,$2,$3::jsonb,$4,NOW())
     ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,
       subscription=EXCLUDED.subscription,user_agent=EXCLUDED.user_agent,last_seen_at=NOW()`,
    [req.auth.userId, subscription.endpoint, JSON.stringify(subscription), req.get('user-agent') || '']
  );
  return ok(res, { subscribed: true });
}));

router.post('/subscriptions/remove', asyncHandler(async (req, res) => {
  const endpoint = z.string().url().max(2048).parse(req.body.endpoint);
  await query('DELETE FROM web_push_subscriptions WHERE user_id=$1 AND endpoint=$2', [req.auth.userId, endpoint]);
  return ok(res, { unsubscribed: true });
}));

router.post('/test-push', asyncHandler(async (req, res) => {
  if (!isWebPushConfigured()) return ok(res, { sent: false, reason: 'VAPID_NOT_CONFIGURED' });
  const result = await sendPushToUser(req.auth.userId, {
    title: 'Soul Society Push Test',
    body: 'Browser push is connected. Timed alerts can reach this device.',
    url: '/settings',
    tag: `push-test:${Date.now()}`,
  });
  return ok(res, { sent: result.sent > 0, devices: result.sent });
}));

router.get('/scheduled', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id,title,notes,due_at,reminder_minutes,delivered_at,dismissed_at,created_at
     FROM user_reminders WHERE user_id=$1 ORDER BY due_at ASC LIMIT 100`,
    [req.auth.userId]
  );
  return ok(res, rows);
}));

router.post('/scheduled', asyncHandler(async (req, res) => {
  const data = z.object({
    title: z.string().trim().min(2).max(120),
    notes: z.string().max(1000).optional(),
    dueAt: z.string().datetime({ offset: true }),
    reminderMinutes: z.number().int().min(0).max(10080).default(10),
  }).parse(req.body);
  const dueAt = new Date(data.dueAt);
  if (dueAt.getTime() <= Date.now()) throw new AppError(400, 'REMINDER_IN_PAST', 'Choose a reminder time in the future.');
  const { rows } = await query(
    `INSERT INTO user_reminders (user_id,title,notes,due_at,reminder_minutes)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [req.auth.userId, data.title, data.notes || '', dueAt, data.reminderMinutes]
  );
  return created(res, rows[0]);
}));

router.post('/scheduled/:id/dismiss', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE user_reminders SET dismissed_at=NOW(),updated_at=NOW()
     WHERE id=$1 AND user_id=$2 AND dismissed_at IS NULL RETURNING id`,
    [req.params.id, req.auth.userId]
  );
  if (!rows[0]) throw new AppError(404, 'REMINDER_NOT_FOUND', 'Reminder not found.');
  return ok(res, { dismissed: true, id: rows[0].id });
}));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { rows } = await query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [req.auth.userId]
    );
    const unreadCount = rows.filter((n) => !n.is_read).length;
    return ok(res, { notifications: rows, unreadCount });
  })
);

router.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    await query(
      'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2',
      [req.params.id, req.auth.userId]
    );
    return ok(res, { read: true });
  })
);

router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [
      req.auth.userId,
    ]);
    return ok(res, { readAll: true });
  })
);

router.delete(
  '/clear-all',
  asyncHandler(async (req, res) => {
    const { rowCount } = await query(
      'DELETE FROM notifications WHERE user_id=$1',
      [req.auth.userId]
    );
    return ok(res, { cleared: true, deletedCount: rowCount });
  })
);

export default router;
