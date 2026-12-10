CREATE TABLE IF NOT EXISTS goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT '',
  horizon VARCHAR(24) NOT NULL DEFAULT 'quarterly'
    CHECK (horizon IN ('daily','weekly','monthly','quarterly','yearly','multi_year','custom')),
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('draft','active','paused','completed','archived')),
  target_value NUMERIC(12,2) NOT NULL DEFAULT 100,
  current_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit VARCHAR(32) DEFAULT '%',
  start_date DATE,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS goal_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT '',
  target_value NUMERIC(12,2) NOT NULL DEFAULT 100,
  current_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  xp_reward INTEGER NOT NULL DEFAULT 250,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  region_id UUID REFERENCES world_regions(id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT '',
  difficulty VARCHAR(24) NOT NULL DEFAULT 'hard',
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('planned','active','paused','completed','archived')),
  progress_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  start_date DATE,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campaign_chapters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  chapter_number INTEGER NOT NULL DEFAULT 1,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT '',
  completion_condition TEXT DEFAULT '',
  status VARCHAR(24) NOT NULL DEFAULT 'available'
    CHECK (status IN ('locked','available','in_progress','completed')),
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES campaign_chapters(id) ON DELETE SET NULL,
  milestone_id UUID REFERENCES goal_milestones(id) ON DELETE SET NULL,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT DEFAULT '',
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('planned','active','paused','completed','archived')),
  progress_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  campaign_id UUID REFERENCES campaigns(id) ON DELETE SET NULL,
  chapter_id UUID REFERENCES campaign_chapters(id) ON DELETE SET NULL,
  milestone_id UUID REFERENCES goal_milestones(id) ON DELETE SET NULL,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  source_type VARCHAR(24) NOT NULL DEFAULT 'user'
    CHECK (source_type IN ('user','system','ai')),
  quest_type VARCHAR(24) NOT NULL DEFAULT 'side'
    CHECK (quest_type IN ('daily_main','daily_secondary','weekly','monthly','side','recovery','story')),
  name VARCHAR(200) NOT NULL,
  description TEXT DEFAULT '',
  difficulty VARCHAR(24) NOT NULL DEFAULT 'normal'
    CHECK (difficulty IN ('trivial','easy','normal','hard','epic','legendary','mythical')),
  priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 5),
  status VARCHAR(24) NOT NULL DEFAULT 'available'
    CHECK (status IN ('locked','available','active','in_progress','completed','failed','paused','recovery_required','archived')),
  start_date TIMESTAMPTZ,
  due_date TIMESTAMPTZ,
  estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_minutes >= 1),
  actual_minutes INTEGER NOT NULL DEFAULT 0 CHECK (actual_minutes >= 0),
  progress_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (progress_pct BETWEEN 0 AND 100),
  xp_reward INTEGER NOT NULL DEFAULT 75,
  currency_reward INTEGER NOT NULL DEFAULT 25,
  stat_rewards JSONB NOT NULL DEFAULT '{"discipline":0.5,"focus":0.5}'::jsonb,
  prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb,
  completion_notes TEXT DEFAULT '',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  client_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quests_user_status_due
  ON quests(user_id, status, due_date)
  WHERE is_archived = FALSE;

CREATE TABLE IF NOT EXISTS quest_recurrences (
  quest_id UUID PRIMARY KEY REFERENCES quests(id) ON DELETE CASCADE,
  frequency VARCHAR(24) NOT NULL CHECK (frequency IN ('daily','weekly','monthly','custom')),
  interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count >= 1),
  days_of_week JSONB DEFAULT '[]'::jsonb,
  next_due_at TIMESTAMPTZ,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS quest_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id UUID NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  completion_period_key VARCHAR(64) NOT NULL,
  xp_granted INTEGER NOT NULL DEFAULT 0,
  currency_granted INTEGER NOT NULL DEFAULT 0,
  stat_deltas JSONB NOT NULL DEFAULT '{}'::jsonb,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  quality_rating INTEGER NOT NULL DEFAULT 3 CHECK (quality_rating BETWEEN 1 AND 5),
  notes TEXT DEFAULT '',
  explanation JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(quest_id, completion_period_key)
);

CREATE TABLE IF NOT EXISTS quest_progress_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id UUID NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  previous_status VARCHAR(24),
  new_status VARCHAR(24),
  previous_pct NUMERIC(5,2),
  new_pct NUMERIC(5,2),
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS habits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  description TEXT DEFAULT '',
  frequency VARCHAR(24) NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily','weekly')),
  target_per_period INTEGER NOT NULL DEFAULT 1,
  difficulty VARCHAR(24) NOT NULL DEFAULT 'easy',
  stat_rewards JSONB NOT NULL DEFAULT '{"discipline":0.6,"vitality":0.4}'::jsonb,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS habit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  habit_id UUID NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  completed_count INTEGER NOT NULL DEFAULT 1,
  notes TEXT DEFAULT '',
  xp_granted INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(habit_id, log_date)
);

CREATE TABLE IF NOT EXISTS activity_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id UUID REFERENCES quests(id) ON DELETE SET NULL,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'running'
    CHECK (status IN ('running','paused','completed','cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_resumed_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  accumulated_seconds INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_seconds >= 0),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evidence_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id UUID REFERENCES quests(id) ON DELETE CASCADE,
  activity_session_id UUID REFERENCES activity_sessions(id) ON DELETE SET NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes BIGINT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
