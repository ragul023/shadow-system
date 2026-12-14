-- Optional daily local-time reminder for habits. A NULL time means no reminder.
ALTER TABLE habits
  ADD COLUMN IF NOT EXISTS reminder_time TIME;
