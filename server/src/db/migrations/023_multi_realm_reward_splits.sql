ALTER TABLE quests
  ADD COLUMN IF NOT EXISTS region_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE habits
  ADD COLUMN IF NOT EXISTS region_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE quests
SET region_ids = jsonb_build_array(region_id::text)
WHERE region_id IS NOT NULL AND jsonb_array_length(region_ids) = 0;

UPDATE habits
SET region_ids = jsonb_build_array(region_id::text)
WHERE region_id IS NOT NULL AND jsonb_array_length(region_ids) = 0;

CREATE TABLE IF NOT EXISTS realm_reward_allocations (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  source_type VARCHAR(32) NOT NULL,
  source_id UUID NOT NULL,
  region_id UUID NOT NULL REFERENCES world_regions(id) ON DELETE CASCADE,
  xp_amount INTEGER NOT NULL DEFAULT 0 CHECK (xp_amount >= 0),
  coins_amount INTEGER NOT NULL DEFAULT 0 CHECK (coins_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (idempotency_key, region_id)
);

CREATE INDEX IF NOT EXISTS idx_realm_reward_allocations_region
  ON realm_reward_allocations(user_id, region_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_realm_reward_allocations_source
  ON realm_reward_allocations(user_id, source_type, source_id, region_id);
