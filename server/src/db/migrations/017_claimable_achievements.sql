-- Achievement collection claims are presentation state only; app reward ledgers are unchanged.
ALTER TABLE achievement_unlocks
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_achievement_unlocks_pending
  ON achievement_unlocks(user_id, unlocked_at)
  WHERE claimed_at IS NULL;
