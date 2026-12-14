import * as webpush from 'web-push';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../config/database.js';

const SCHEDULE_INTERVAL_MS = 30_000;
const MAX_EVENTS_PER_PASS = 30;
let schedulerTimer = null;
let schedulerBusy = false;
let pushReady = false;

export function isWebPushConfigured() {
  return Boolean(env.webPushPublicKey && env.webPushPrivateKey);
}

export function initializeWebPush() {
  if (!isWebPushConfigured()) {
    console.warn('[PUSH] Web Push is disabled; set WEB_PUSH_PUBLIC_KEY and WEB_PUSH_PRIVATE_KEY.');
    return false;
  }
  try {
    webpush.setVapidDetails(env.webPushSubject, env.webPushPublicKey, env.webPushPrivateKey);
    pushReady = true;
    console.log('[PUSH] Web Push is configured.');
    return true;
  } catch (error) {
    console.error('[PUSH] Invalid VAPID configuration:', error.message);
    pushReady = false;
    return false;
  }
}

export async function sendPushToUser(userId, payload) {
  if (!pushReady) return { sent: 0, skipped: true };
  const { rows: subscriptions } = await pool.query(
    `SELECT s.id, s.endpoint, s.subscription
     FROM web_push_subscriptions s
     JOIN system_settings settings ON settings.user_id = s.user_id
     WHERE s.user_id = $1 AND settings.notifications_browser = TRUE`,
    [userId]
  );
  let sent = 0;
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(sub.subscription, JSON.stringify(payload), { TTL: 86400 });
      sent += 1;
      await pool.query('UPDATE web_push_subscriptions SET last_seen_at = NOW() WHERE id = $1', [sub.id]);
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await pool.query('DELETE FROM web_push_subscriptions WHERE id = $1', [sub.id]);
      } else {
        console.error(`[PUSH] Delivery failed (${error.statusCode || 'network'}):`, error.message);
      }
    }
  }
  return { sent, skipped: subscriptions.length === 0 };
}

async function enqueueScheduledEvents() {
  const statements = [
    `INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
     SELECT 'quest:'||q.id||':'||EXTRACT(EPOCH FROM q.due_date)::bigint||':'||q.reminder_minutes,
            q.user_id,'Quest deadline approaching',
            '“'||q.name||'” is due at '||TO_CHAR(q.due_date AT TIME ZONE 'Asia/Kolkata','HH12:MI AM')||'.',
            '/quests',q.due_date - make_interval(mins => q.reminder_minutes)
     FROM quests q
     JOIN system_settings ss ON ss.user_id=q.user_id AND ss.notifications_browser=TRUE
     WHERE q.due_date IS NOT NULL AND q.reminder_minutes IS NOT NULL
       AND q.status NOT IN ('completed','failed','archived') AND q.is_archived=FALSE
       AND q.due_date > NOW()-INTERVAL '24 hours'
       AND q.due_date-make_interval(mins => q.reminder_minutes) <= NOW()
       AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=q.user_id)
     ON CONFLICT(event_key) DO NOTHING`,
    `INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
     SELECT 'goal:'||g.id||':'||EXTRACT(EPOCH FROM g.due_at)::bigint||':'||g.reminder_minutes,
            g.user_id,'Goal deadline approaching',
            '“'||g.title||'” is due at '||TO_CHAR(g.due_at AT TIME ZONE 'Asia/Kolkata','HH12:MI AM')||'.',
            '/campaigns',g.due_at-make_interval(mins => g.reminder_minutes)
     FROM goals g
     JOIN system_settings ss ON ss.user_id=g.user_id AND ss.notifications_browser=TRUE
     WHERE g.due_at IS NOT NULL AND g.reminder_minutes IS NOT NULL AND g.status='active'
       AND g.due_at > NOW()-INTERVAL '24 hours'
       AND g.due_at-make_interval(mins => g.reminder_minutes) <= NOW()
       AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=g.user_id)
     ON CONFLICT(event_key) DO NOTHING`,
    `INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
     SELECT 'milestone:'||m.id||':'||EXTRACT(EPOCH FROM m.due_at)::bigint||':'||m.reminder_minutes,
            m.user_id,'Milestone deadline approaching',
            '“'||m.title||'” is due at '||TO_CHAR(m.due_at AT TIME ZONE 'Asia/Kolkata','HH12:MI AM')||'.',
            '/campaigns',m.due_at-make_interval(mins => m.reminder_minutes)
     FROM goal_milestones m
     JOIN system_settings ss ON ss.user_id=m.user_id AND ss.notifications_browser=TRUE
     WHERE m.due_at IS NOT NULL AND m.reminder_minutes IS NOT NULL AND m.is_completed=FALSE
       AND m.due_at > NOW()-INTERVAL '24 hours'
       AND m.due_at-make_interval(mins => m.reminder_minutes) <= NOW()
       AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=m.user_id)
     ON CONFLICT(event_key) DO NOTHING`,
    `INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
     SELECT 'operation:'||cc.id||':'||EXTRACT(EPOCH FROM cc.operation_started_at)::bigint,
            cc.user_id,'Operation time is running out',
            '“'||cc.title||'” closes soon. Finish its real-life missions before the timer ends.',
            '/campaigns',expires_at-INTERVAL '15 minutes'
     FROM campaign_chapters cc
     CROSS JOIN LATERAL (SELECT cc.operation_started_at + cc.operation_duration_hours*INTERVAL '1 hour' AS expires_at) timer
     JOIN system_settings ss ON ss.user_id=cc.user_id AND ss.notifications_browser=TRUE
     WHERE cc.status='in_progress' AND cc.operation_started_at IS NOT NULL
       AND expires_at > NOW()-INTERVAL '24 hours' AND expires_at-INTERVAL '15 minutes' <= NOW()
       AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=cc.user_id)
     ON CONFLICT(event_key) DO NOTHING`,
    `INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
     SELECT 'incursion:'||dr.id||':'||EXTRACT(EPOCH FROM dr.deadline_at)::bigint,
            dr.user_id,'Incursion deadline approaching',
            'Your active Hollow Incursion closes within an hour. Return to the gate and finish the run.',
            '/dungeons',dr.deadline_at-INTERVAL '1 hour'
     FROM dungeon_runs dr
     JOIN system_settings ss ON ss.user_id=dr.user_id AND ss.notifications_browser=TRUE
     WHERE dr.status='active' AND dr.deadline_at IS NOT NULL
       AND dr.deadline_at > NOW()-INTERVAL '24 hours' AND dr.deadline_at-INTERVAL '1 hour' <= NOW()
       AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=dr.user_id)
     ON CONFLICT(event_key) DO NOTHING`,
  ];
  for (const statement of statements) await pool.query(statement);

  await withTransaction(async (client) => {
    await client.query(
      `WITH due AS (
         SELECT r.id,r.user_id,r.title,r.notes,r.due_at,r.reminder_minutes
         FROM user_reminders r
         JOIN system_settings ss ON ss.user_id=r.user_id AND ss.notifications_browser=TRUE
         WHERE r.delivered_at IS NULL AND r.dismissed_at IS NULL
           AND r.due_at > NOW()-INTERVAL '24 hours'
           AND r.due_at-make_interval(mins => r.reminder_minutes) <= NOW()
           AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=r.user_id)
         FOR UPDATE OF r SKIP LOCKED
       ), queued AS (
         INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
         SELECT 'reminder:'||id||':'||EXTRACT(EPOCH FROM due_at)::bigint,
                user_id,'Soul Society Reminder',LEFT(title||CASE WHEN notes='' THEN '' ELSE ' — '||notes END,600),
                '/reminders',due_at-make_interval(mins => reminder_minutes)
         FROM due ON CONFLICT(event_key) DO NOTHING RETURNING user_id
       )
       UPDATE user_reminders r SET delivered_at=NOW(),updated_at=NOW()
       FROM due WHERE r.id=due.id`
    );

    await client.query(
      `WITH eligible AS (
         SELECT n.id,n.user_id,n.title,n.message,n.created_at
         FROM notifications n
         WHERE n.browser_sent_at IS NULL AND n.created_at <= NOW()-INTERVAL '5 seconds'
         ORDER BY n.created_at ASC LIMIT 100 FOR UPDATE SKIP LOCKED
       ), queued AS (
         INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
         SELECT 'system-notification:'||e.id,e.user_id,LEFT(e.title,160),LEFT(e.message,600),'/',e.created_at
         FROM eligible e
         JOIN system_settings ss ON ss.user_id=e.user_id AND ss.notifications_browser=TRUE
         WHERE EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=e.user_id)
         ON CONFLICT(event_key) DO NOTHING RETURNING event_key
       )
       UPDATE notifications n SET browser_sent_at=NOW()
       FROM eligible e WHERE n.id=e.id`
    );

    await client.query(
      `WITH clock AS (
         SELECT NOW() AT TIME ZONE 'Asia/Kolkata' AS local_now,
                (NOW() AT TIME ZONE 'UTC')::date AS utc_date
       )
       INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
       SELECT 'habit:'||h.id||':'||clock.utc_date||':'||TO_CHAR(h.reminder_time,'HH24MI'),
              h.user_id,'Habit reminder',
              'Time for “'||h.name||'”. Check in when you complete it.',
              '/quests',NOW()
       FROM habits h
       JOIN system_settings ss ON ss.user_id=h.user_id AND ss.notifications_browser=TRUE
       CROSS JOIN clock
       WHERE h.is_active=TRUE AND h.frequency='daily' AND h.reminder_time IS NOT NULL
         AND h.reminder_time <= clock.local_now::time
         AND h.reminder_time > (clock.local_now::time - INTERVAL '10 minutes')
         AND NOT EXISTS(
           SELECT 1 FROM habit_logs hl
           WHERE hl.habit_id=h.id AND hl.log_date=clock.utc_date
         )
         AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=h.user_id)
       ON CONFLICT(event_key) DO NOTHING`
    );
    await client.query(
      `WITH local_clock AS (
         SELECT NOW() AT TIME ZONE 'Asia/Kolkata' AS local_now,
                EXTRACT(EPOCH FROM (NOW() AT TIME ZONE 'Asia/Kolkata')::time) AS current_seconds,
                (NOW() AT TIME ZONE 'UTC')::date AS streak_date
       ), candidates AS (
         SELECT hp.user_id,hp.current_streak,hp.last_active_date,ss.streak_reminder_time,
                clock.streak_date,EXTRACT(EPOCH FROM ss.streak_reminder_time) AS start_seconds
         FROM hunter_profiles hp
         JOIN system_settings ss ON ss.user_id=hp.user_id AND ss.notifications_browser=TRUE AND ss.notifications_streak=TRUE
         CROSS JOIN local_clock clock
         WHERE hp.current_streak > 0
           AND hp.last_active_date = clock.streak_date - 1
           AND EXISTS(SELECT 1 FROM web_push_subscriptions s WHERE s.user_id=hp.user_id)
           AND CASE
             WHEN EXTRACT(EPOCH FROM ss.streak_reminder_time)+3600 >= 86400
               THEN clock.current_seconds >= EXTRACT(EPOCH FROM ss.streak_reminder_time)
                 OR clock.current_seconds < EXTRACT(EPOCH FROM ss.streak_reminder_time)+3600-86400
             ELSE clock.current_seconds >= EXTRACT(EPOCH FROM ss.streak_reminder_time)
               AND clock.current_seconds < EXTRACT(EPOCH FROM ss.streak_reminder_time)+3600
           END
       )
       INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
       SELECT 'streak-risk:'||user_id||':'||streak_date,
              user_id,'Your Soul Reaper streak is at risk',
              'Your '||current_streak||'-day streak needs one completed activity before the UTC day closes.',
              '/',NOW()
       FROM candidates ON CONFLICT(event_key) DO NOTHING`
    );
  });
}

async function deliverPendingEvents() {
  const events = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM push_notification_events
       WHERE delivered_at IS NULL AND scheduled_at <= NOW() AND attempts < 5
         AND (claimed_at IS NULL OR claimed_at < NOW()-INTERVAL '5 minutes')
       ORDER BY scheduled_at ASC,created_at ASC
       LIMIT $1 FOR UPDATE SKIP LOCKED`,
      [MAX_EVENTS_PER_PASS]
    );
    if (!rows.length) return [];
    const ids = rows.map((event) => event.id);
    await client.query(
      'UPDATE push_notification_events SET claimed_at=NOW() WHERE id=ANY($1::uuid[])',
      [ids]
    );
    return rows;
  });

  for (const event of events) {
    try {
      const { rows: settings } = await pool.query(
        `SELECT notifications_browser FROM system_settings WHERE user_id=$1`,
        [event.user_id]
      );
      if (!settings[0]?.notifications_browser) {
        await pool.query('UPDATE push_notification_events SET delivered_at=NOW(),claimed_at=NULL WHERE id=$1', [event.id]);
        continue;
      }
      const result = await sendPushToUser(event.user_id, {
        title: event.title,
        body: event.body,
        url: event.target_path || '/',
        tag: event.event_key,
      });
      if (result.sent > 0 || result.skipped) {
        await pool.query('UPDATE push_notification_events SET delivered_at=NOW(),claimed_at=NULL,last_error=NULL WHERE id=$1', [event.id]);
      } else {
        throw new Error('No push endpoint accepted the notification.');
      }
    } catch (error) {
      await pool.query(
        `UPDATE push_notification_events SET attempts=attempts+1,claimed_at=NULL,last_error=$2,
           delivered_at=CASE WHEN attempts >= 4 THEN NOW() ELSE NULL END
         WHERE id=$1`,
        [event.id, String(error.message || error).slice(0, 1000)]
      );
      console.error('[PUSH] Scheduled notification failed:', error.message);
    }
  }
}

async function runPass() {
  if (schedulerBusy || !pushReady) return;
  schedulerBusy = true;
  try {
    await enqueueScheduledEvents();
    await deliverPendingEvents();
  } catch (error) {
    console.error('[PUSH] Scheduler pass failed:', error.message);
  } finally {
    schedulerBusy = false;
  }
}

export function startPushNotificationScheduler() {
  if (!initializeWebPush() || schedulerTimer) return () => {};
  void runPass();
  schedulerTimer = setInterval(() => void runPass(), SCHEDULE_INTERVAL_MS);
  return () => {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  };
}
