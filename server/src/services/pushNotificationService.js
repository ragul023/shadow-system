import * as webpush from 'web-push';
import { env } from '../config/env.js';
import { pool, withTransaction } from '../config/database.js';

const SCHEDULE_INTERVAL_MS = 30_000;
const MAX_EVENTS_PER_PASS = 30;
let schedulerTimer = null;
let schedulerBusy = false;
let pushReady = false;

const RANDOM_NOTIFICATION_ICONS = [
  '/notification-icons/ichigo.webp',
  '/notification-icons/rukia.webp',
  '/notification-icons/aizen.webp',
  '/notification-icons/yhwach.webp',
  '/notification-icons/hollow-ichigo.webp',
];

const RANK_ICON_PATHS = {
  E: '/assets/progression/progression-icons/substitute-soulreaper.webp',
  D: '/assets/progression/progression-icons/bankai.webp',
  C: '/assets/progression/progression-icons/inner-hollow-awakening.webp',
  B: '/assets/progression/progression-icons/vizard-ichigo.webp',
  A: '/assets/progression/progression-icons/vastro-lorde.webp',
  S: '/assets/progression/progression-icons/mugetsu.webp',
  NATIONAL: '/assets/progression/progression-icons/fullbringer.webp',
  SS: '/assets/progression/progression-icons/fullbringer-bankai.webp',
  SSS: '/assets/progression/progression-icons/shikai-tybw.webp',
  MONARCH: '/assets/progression/progression-icons/true-shikai.webp',
  SHADOW_MONARCH: '/assets/progression/progression-icons/hollow-shikai.webp',
  HORN_OF_SALVATION: '/assets/progression/progression-icons/horn-of-salvation.webp',
  HORN_TRUE_BANKAI: '/assets/progression/progression-icons/true-bankai.webp',
};

function rankIconFromEventKey(eventKey = '') {
  const match = /^rank-near:[^:]+:([^:]+):/.exec(eventKey);
  return match ? RANK_ICON_PATHS[match[1]] || null : null;
}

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
  const notificationPayload = {
    ...payload,
    icon: payload.icon || RANDOM_NOTIFICATION_ICONS[Math.floor(Math.random() * RANDOM_NOTIFICATION_ICONS.length)],
    image: payload.image || '/notification-frame.webp',
  };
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
      await webpush.sendNotification(sub.subscription, JSON.stringify(notificationPayload), { TTL: 86400 });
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
                (NOW() AT TIME ZONE 'Asia/Kolkata')::date AS local_date
       )
       INSERT INTO push_notification_events (event_key,user_id,title,body,target_path,scheduled_at)
       SELECT 'habit:'||h.id||':'||clock.local_date||':'||TO_CHAR(reminder.time_value,'HH24MI'),
              h.user_id,'Habit reminder',
              'Time for “'||h.name||'”. Check in when you complete it.',
              '/quests',NOW()
       FROM habits h
       JOIN system_settings ss ON ss.user_id=h.user_id AND ss.notifications_browser=TRUE
       CROSS JOIN clock
       CROSS JOIN LATERAL (
         SELECT reminder_value::time AS time_value
         FROM jsonb_array_elements_text(
           CASE
             WHEN jsonb_array_length(h.reminder_times) > 0 THEN h.reminder_times
             WHEN h.reminder_time IS NOT NULL THEN jsonb_build_array(TO_CHAR(h.reminder_time,'HH24:MI'))
             ELSE '[]'::jsonb
           END
         ) AS reminder_values(reminder_value)
       ) reminder
       WHERE h.is_active=TRUE
         AND (
           (jsonb_array_length(h.days_of_week) > 0 AND h.days_of_week @> jsonb_build_array(EXTRACT(DOW FROM clock.local_date)::integer))
           OR (jsonb_array_length(h.days_of_week) = 0 AND h.next_due_date <= clock.local_date)
         )
         AND reminder.time_value <= clock.local_now::time
         AND reminder.time_value > (clock.local_now::time - INTERVAL '10 minutes')
         AND NOT EXISTS(
           SELECT 1 FROM habit_logs hl
           WHERE hl.habit_id=h.id AND hl.log_date=clock.local_date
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

    await client.query(
      `WITH local_clock AS (
         SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::date AS local_date
       ), candidates AS (
         SELECT hp.user_id, next_rank.code, next_rank.title,
                '/assets/progression/progression-icons/' || next_rank.icon_file AS rank_icon,
                clock.local_date, ss.notifications_in_app, ss.notifications_browser
         FROM hunter_profiles hp
         JOIN hunter_ranks current_rank ON current_rank.id=hp.current_rank_id
         JOIN system_settings ss ON ss.user_id=hp.user_id
         CROSS JOIN local_clock clock
         CROSS JOIN LATERAL (
           SELECT r.code,r.title,r.tier_order,r.min_level,r.min_total_stats,
                  r.min_milestones,r.min_bosses,r.min_streak,
                  CASE r.code
                    WHEN 'E' THEN 'substitute-soulreaper.webp'
                    WHEN 'D' THEN 'bankai.webp'
                    WHEN 'C' THEN 'inner-hollow-awakening.webp'
                    WHEN 'B' THEN 'vizard-ichigo.webp'
                    WHEN 'A' THEN 'vastro-lorde.webp'
                    WHEN 'S' THEN 'mugetsu.webp'
                    WHEN 'NATIONAL' THEN 'fullbringer.webp'
                    WHEN 'SS' THEN 'fullbringer-bankai.webp'
                    WHEN 'SSS' THEN 'shikai-tybw.webp'
                    WHEN 'MONARCH' THEN 'true-shikai.webp'
                    WHEN 'SHADOW_MONARCH' THEN 'hollow-shikai.webp'
                    WHEN 'HORN_OF_SALVATION' THEN 'horn-of-salvation.webp'
                    WHEN 'HORN_TRUE_BANKAI' THEN 'true-bankai.webp'
                  END AS icon_file
           FROM hunter_ranks r
           WHERE r.tier_order<=current_rank.tier_order+1
             AND NOT EXISTS (
               SELECT 1 FROM progression_claims pc
               WHERE pc.user_id=hp.user_id AND pc.rank_code=r.code
             )
           ORDER BY r.tier_order LIMIT 1
         ) next_rank
         CROSS JOIN LATERAL (
           SELECT COALESCE(SUM(hs.strength+hs.intelligence+hs.discipline+hs.agility+
                               hs.vitality+hs.wisdom+hs.focus+hs.creativity),0) AS total_stats
           FROM hunter_stats hs WHERE hs.hunter_id=hp.id
         ) stat_total
         WHERE (ss.notifications_in_app=TRUE OR ss.notifications_browser=TRUE)
           AND next_rank.icon_file IS NOT NULL
           AND (
             next_rank.tier_order<=current_rank.tier_order
             OR (
               (next_rank.min_level=0 OR hp.level>=next_rank.min_level*0.8)
               AND (next_rank.min_total_stats=0 OR stat_total.total_stats>=next_rank.min_total_stats*0.8)
               AND (next_rank.min_milestones=0 OR hp.total_milestones_completed>=next_rank.min_milestones*0.8)
               AND (next_rank.min_bosses=0 OR hp.total_bosses_defeated>=next_rank.min_bosses*0.8)
               AND (next_rank.min_streak=0 OR hp.longest_streak>=next_rank.min_streak*0.8)
             )
           )
       ), queued AS (
         INSERT INTO push_notification_events(event_key,user_id,title,body,target_path,scheduled_at)
         SELECT 'rank-near:'||user_id||':'||code||':'||local_date::text,
                user_id,'Your next form is within reach',
                title||' is coming into reach. Keep training today; your next release is closer than ever.',
                '/profile',NOW()
         FROM candidates ON CONFLICT(event_key) DO NOTHING
         RETURNING event_key,user_id,title,body
       )
       INSERT INTO notifications(user_id,type,title,message,metadata,browser_sent_at)
       SELECT c.user_id,'rank_progression',q.title,q.body,
              jsonb_build_object('rankCode',c.code,'rankIcon',c.rank_icon,'targetPath','/profile'),
              CASE WHEN c.notifications_browser THEN NOW() ELSE NULL END
       FROM queued q JOIN candidates c ON q.user_id=c.user_id
       WHERE c.notifications_in_app=TRUE`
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
      const rankCode = rankIconFromEventKey(event.event_key)
        ? event.event_key.split(':')[2]
        : null;
      if (rankCode) {
        const { rows: claims } = await pool.query(
          'SELECT 1 FROM progression_claims WHERE user_id=$1 AND rank_code=$2 LIMIT 1',
          [event.user_id, rankCode]
        );
        if (claims.length) {
          await pool.query(
            'UPDATE push_notification_events SET delivered_at=NOW(),claimed_at=NULL WHERE id=$1',
            [event.id]
          );
          continue;
        }
      }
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
        icon: rankIconFromEventKey(event.event_key),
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
  if (schedulerBusy) return;
  schedulerBusy = true;
  try {
    await enqueueScheduledEvents();
    if (pushReady) {
      await deliverPendingEvents();
    } else {
      await pool.query(
        `UPDATE push_notification_events SET delivered_at=NOW()
         WHERE delivered_at IS NULL AND event_key LIKE 'rank-near:%' AND scheduled_at<=NOW()`
      );
    }
  } catch (error) {
    console.error('[PUSH] Scheduler pass failed:', error.message);
  } finally {
    schedulerBusy = false;
  }
}

export function startPushNotificationScheduler() {
  initializeWebPush();
  if (schedulerTimer) return () => {};
  void runPass();
  schedulerTimer = setInterval(() => void runPass(), SCHEDULE_INTERVAL_MS);
  return () => {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  };
}
