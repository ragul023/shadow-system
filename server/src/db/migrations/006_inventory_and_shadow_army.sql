CREATE TABLE IF NOT EXISTS equipment_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(64) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  slot_code VARCHAR(32) NOT NULL REFERENCES equipment_slots(code),
  rarity VARCHAR(24) NOT NULL DEFAULT 'common'
    CHECK (rarity IN ('common','uncommon','rare','epic','legendary','mythical','divine')),
  set_name VARCHAR(80),
  stat_bonuses JSONB NOT NULL DEFAULT '{}'::jsonb,
  visual_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_path VARCHAR(255),
  unlock_condition TEXT NOT NULL DEFAULT 'System Store',
  gold_cost INTEGER NOT NULL DEFAULT 100,
  is_craftable BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  upgrade_level INTEGER NOT NULL DEFAULT 0 CHECK (upgrade_level BETWEEN 0 AND 10),
  acquired_via VARCHAR(64) NOT NULL DEFAULT 'reward',
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, item_id)
);

CREATE TABLE IF NOT EXISTS equipped_items (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot_code VARCHAR(32) NOT NULL REFERENCES equipment_slots(code),
  user_inventory_id UUID NOT NULL REFERENCES user_inventory(id) ON DELETE CASCADE,
  equipped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, slot_code)
);

CREATE TABLE IF NOT EXISTS item_upgrades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_inventory_id UUID NOT NULL REFERENCES user_inventory(id) ON DELETE CASCADE,
  from_level INTEGER NOT NULL,
  to_level INTEGER NOT NULL,
  gold_spent INTEGER NOT NULL,
  upgraded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shadow_soldiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  title VARCHAR(120) NOT NULL,
  rarity VARCHAR(24) NOT NULL DEFAULT 'epic',
  description TEXT NOT NULL,
  special_ability VARCHAR(160) NOT NULL,
  unlock_condition TEXT NOT NULL,
  visual_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  model_path VARCHAR(255),
  power_rating INTEGER NOT NULL DEFAULT 180
);

CREATE TABLE IF NOT EXISTS user_shadow_army (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  soldier_id UUID NOT NULL REFERENCES shadow_soldiers(id) ON DELETE CASCADE,
  rank_level INTEGER NOT NULL DEFAULT 1,
  extracted_from VARCHAR(160) NOT NULL DEFAULT 'Boss Conquest',
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, soldier_id)
);
