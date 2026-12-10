CREATE TABLE IF NOT EXISTS hunter_ranks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(64) NOT NULL,
  title VARCHAR(120) NOT NULL,
  tier_order INTEGER NOT NULL UNIQUE,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  min_level INTEGER NOT NULL DEFAULT 1,
  min_total_stats NUMERIC(10,2) NOT NULL DEFAULT 80,
  min_milestones INTEGER NOT NULL DEFAULT 0,
  min_bosses INTEGER NOT NULL DEFAULT 0,
  min_streak INTEGER NOT NULL DEFAULT 0,
  color_hex VARCHAR(16) NOT NULL DEFAULT '#36B8FF',
  aura_effect VARCHAR(64) NOT NULL DEFAULT 'faint_mist',
  evolution_stage INTEGER NOT NULL DEFAULT 1,
  unlock_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hunter_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  hunter_name VARCHAR(80) NOT NULL DEFAULT 'Sung Jin-Woo',
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  current_xp BIGINT NOT NULL DEFAULT 0 CHECK (current_xp >= 0),
  total_xp BIGINT NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
  gold BIGINT NOT NULL DEFAULT 100 CHECK (gold >= 0),
  stat_points INTEGER NOT NULL DEFAULT 0 CHECK (stat_points >= 0),
  skill_points INTEGER NOT NULL DEFAULT 0 CHECK (skill_points >= 0),
  current_rank_id UUID REFERENCES hunter_ranks(id),
  evolution_stage INTEGER NOT NULL DEFAULT 1 CHECK (evolution_stage >= 1),
  overall_power INTEGER NOT NULL DEFAULT 100,
  active_title VARCHAR(120) NOT NULL DEFAULT 'Awakened Weakest',
  unlocked_titles JSONB NOT NULL DEFAULT '["Awakened Weakest"]'::jsonb,
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  longest_streak INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
  last_active_date DATE,
  total_quests_completed INTEGER NOT NULL DEFAULT 0,
  total_milestones_completed INTEGER NOT NULL DEFAULT 0,
  total_bosses_defeated INTEGER NOT NULL DEFAULT 0,
  pending_rank_up_cinematic BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hunter_stats (
  hunter_id UUID PRIMARY KEY REFERENCES hunter_profiles(id) ON DELETE CASCADE,
  strength NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (strength >= 0),
  intelligence NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (intelligence >= 0),
  discipline NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (discipline >= 0),
  agility NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (agility >= 0),
  vitality NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (vitality >= 0),
  wisdom NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (wisdom >= 0),
  focus NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (focus >= 0),
  creativity NUMERIC(10,2) NOT NULL DEFAULT 10.00 CHECK (creativity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stat_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hunter_id UUID NOT NULL REFERENCES hunter_profiles(id) ON DELETE CASCADE,
  stat_key VARCHAR(32) NOT NULL,
  delta NUMERIC(10,2) NOT NULL,
  previous_value NUMERIC(10,2) NOT NULL,
  new_value NUMERIC(10,2) NOT NULL,
  source_type VARCHAR(48) NOT NULL,
  source_id UUID,
  reason TEXT NOT NULL,
  is_correction BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stat_history_user_created
  ON stat_history(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS avatar_evolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stage_number INTEGER NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  rank_code VARCHAR(32) NOT NULL,
  description TEXT NOT NULL,
  visual_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_path VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS hunter_evolution_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hunter_id UUID NOT NULL REFERENCES hunter_profiles(id) ON DELETE CASCADE,
  evolution_stage INTEGER NOT NULL,
  rank_code VARCHAR(32) NOT NULL,
  title_earned VARCHAR(120),
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(hunter_id, evolution_stage)
);
