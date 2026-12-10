CREATE TABLE IF NOT EXISTS dungeons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  environment_theme VARCHAR(48) NOT NULL DEFAULT 'ancient_ruins'
    CHECK (environment_theme IN ('ancient_ruins','shadow_forest','frozen_dungeon','dark_castle','underground_chamber','mystical_dimension')),
  difficulty VARCHAR(24) NOT NULL DEFAULT 'hard',
  required_rank_order INTEGER NOT NULL DEFAULT 1,
  duration_days INTEGER NOT NULL DEFAULT 30,
  xp_reward INTEGER NOT NULL DEFAULT 600,
  currency_reward INTEGER NOT NULL DEFAULT 300,
  is_template BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, code)
);

CREATE TABLE IF NOT EXISTS dungeon_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dungeon_id UUID NOT NULL REFERENCES dungeons(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  completion_criteria TEXT NOT NULL,
  target_count INTEGER NOT NULL DEFAULT 1,
  UNIQUE(dungeon_id, stage_number)
);

CREATE TABLE IF NOT EXISTS dungeon_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dungeon_id UUID NOT NULL REFERENCES dungeons(id) ON DELETE CASCADE,
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','completed','failed','abandoned')),
  current_stage INTEGER NOT NULL DEFAULT 1,
  stage_progress INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS boss_encounters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  dungeon_id UUID REFERENCES dungeons(id) ON DELETE SET NULL,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  environment_theme VARCHAR(48) NOT NULL DEFAULT 'dark_castle',
  difficulty VARCHAR(24) NOT NULL DEFAULT 'epic',
  max_hp INTEGER NOT NULL DEFAULT 100,
  current_hp INTEGER NOT NULL DEFAULT 100,
  real_world_criteria TEXT NOT NULL,
  xp_reward INTEGER NOT NULL DEFAULT 1000,
  currency_reward INTEGER NOT NULL DEFAULT 500,
  reward_item_code VARCHAR(64),
  reward_soldier_code VARCHAR(64),
  visual_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('locked','active','defeated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS boss_victories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  boss_id UUID NOT NULL REFERENCES boss_encounters(id) ON DELETE CASCADE,
  verification_notes TEXT NOT NULL DEFAULT '',
  xp_granted INTEGER NOT NULL DEFAULT 0,
  currency_granted INTEGER NOT NULL DEFAULT 0,
  defeated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, boss_id)
);
