-- Give habits the same rest-day recurrence used by scheduled quests.
ALTER TABLE habits
  ADD COLUMN IF NOT EXISTS rest_days SMALLINT NOT NULL DEFAULT 0
    CHECK (rest_days BETWEEN 0 AND 90),
  ADD COLUMN IF NOT EXISTS next_due_date DATE;

UPDATE habits
SET next_due_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
WHERE next_due_date IS NULL;

ALTER TABLE habits
  ALTER COLUMN next_due_date SET DEFAULT ((NOW() AT TIME ZONE 'Asia/Kolkata')::date),
  ALTER COLUMN next_due_date SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_habits_due_schedule
  ON habits(user_id, next_due_date)
  WHERE is_active = TRUE;
