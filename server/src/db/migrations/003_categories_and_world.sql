CREATE TABLE IF NOT EXISTS life_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(80) NOT NULL,
  description TEXT DEFAULT '',
  icon VARCHAR(48) NOT NULL DEFAULT 'Compass',
  color_hex VARCHAR(16) NOT NULL DEFAULT '#36B8FF',
  default_stats JSONB NOT NULL DEFAULT '{"discipline":0.5,"focus":0.5}'::jsonb,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_life_categories_user
  ON life_categories(user_id) WHERE is_archived = FALSE;

CREATE TABLE IF NOT EXISTS world_regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id UUID REFERENCES life_categories(id) ON DELETE SET NULL,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(96) NOT NULL,
  realm_theme VARCHAR(48) NOT NULL DEFAULT 'citadel',
  description TEXT NOT NULL DEFAULT '',
  position_x NUMERIC(6,2) NOT NULL DEFAULT 0,
  position_y NUMERIC(6,2) NOT NULL DEFAULT 0,
  position_z NUMERIC(6,2) NOT NULL DEFAULT 0,
  required_rank_order INTEGER NOT NULL DEFAULT 1,
  is_unlocked BOOLEAN NOT NULL DEFAULT TRUE,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, slug)
);
