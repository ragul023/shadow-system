-- Timed browser push alerts. Existing dates, progress, rewards, and claims are preserved.
ALTER TABLE quests
  ADD COLUMN IF NOT EXISTS reminder_minutes SMALLINT
    CHECK (reminder_minutes IS NULL OR reminder_minutes BETWEEN 0 AND 10080);

ALTER TABLE goals
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_minutes SMALLINT
    CHECK (reminder_minutes IS NULL OR reminder_minutes BETWEEN 0 AND 10080);

ALTER TABLE goal_milestones
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reminder_minutes SMALLINT
    CHECK (reminder_minutes IS NULL OR reminder_minutes BETWEEN 0 AND 10080);

ALTER TABLE system_settings
  ADD COLUMN IF NOT EXISTS notifications_streak BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS streak_reminder_time TIME NOT NULL DEFAULT '21:00';

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS browser_sent_at TIMESTAMPTZ;
UPDATE notifications SET browser_sent_at = created_at WHERE browser_sent_at IS NULL;

CREATE TABLE IF NOT EXISTS web_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  subscription JSONB NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_web_push_subscriptions_user
  ON web_push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS push_notification_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  body VARCHAR(600) NOT NULL,
  target_path VARCHAR(300) NOT NULL DEFAULT '/',
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  attempts SMALLINT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_notification_events_pending
  ON push_notification_events(scheduled_at, created_at)
  WHERE delivered_at IS NULL;

CREATE TABLE IF NOT EXISTS user_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(120) NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  due_at TIMESTAMPTZ NOT NULL,
  reminder_minutes SMALLINT NOT NULL DEFAULT 10
    CHECK (reminder_minutes BETWEEN 0 AND 10080),
  delivered_at TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_reminders_pending
  ON user_reminders(user_id, due_at)
  WHERE delivered_at IS NULL AND dismissed_at IS NULL;
