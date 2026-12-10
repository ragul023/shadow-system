CREATE TABLE IF NOT EXISTS xp_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hunter_id UUID NOT NULL REFERENCES hunter_profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after_total BIGINT NOT NULL,
  source_type VARCHAR(48) NOT NULL,
  source_id UUID,
  idempotency_key VARCHAR(160) UNIQUE,
  reason TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_xp_tx_user_created
  ON xp_transactions(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS currency_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hunter_id UUID NOT NULL REFERENCES hunter_profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after BIGINT NOT NULL,
  source_type VARCHAR(48) NOT NULL,
  source_id UUID,
  idempotency_key VARCHAR(160) UNIQUE,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  rarity VARCHAR(24) NOT NULL DEFAULT 'rare',
  title_reward VARCHAR(120),
  xp_reward INTEGER NOT NULL DEFAULT 150,
  currency_reward INTEGER NOT NULL DEFAULT 100,
  icon VARCHAR(48) NOT NULL DEFAULT 'Award',
  criteria JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS achievement_unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, achievement_id)
);
