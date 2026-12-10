CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub VARCHAR(255) UNIQUE,
  email VARCHAR(320) NOT NULL UNIQUE,
  is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  csrf_token VARCHAR(128) NOT NULL,
  user_agent TEXT,
  ip_address VARCHAR(64),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active
  ON user_sessions(user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(120) NOT NULL DEFAULT 'Awakened Hunter',
  avatar_url TEXT,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  daily_available_minutes INTEGER NOT NULL DEFAULT 120 CHECK (daily_available_minutes BETWEEN 15 AND 960),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  audio_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  autoplay_audio BOOLEAN NOT NULL DEFAULT FALSE,
  reduced_audio BOOLEAN NOT NULL DEFAULT FALSE,
  master_volume NUMERIC(3,2) NOT NULL DEFAULT 0.70 CHECK (master_volume BETWEEN 0 AND 1),
  music_volume NUMERIC(3,2) NOT NULL DEFAULT 0.55 CHECK (music_volume BETWEEN 0 AND 1),
  sfx_volume NUMERIC(3,2) NOT NULL DEFAULT 0.80 CHECK (sfx_volume BETWEEN 0 AND 1),
  cinematics_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  low_performance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  graphics_quality VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (graphics_quality IN ('low', 'medium', 'ultra')),
  fallback_2d_mode BOOLEAN NOT NULL DEFAULT FALSE,
  notifications_in_app BOOLEAN NOT NULL DEFAULT TRUE,
  notifications_browser BOOLEAN NOT NULL DEFAULT FALSE,
  ai_mentor_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ai_tone VARCHAR(24) NOT NULL DEFAULT 'balanced' CHECK (ai_tone IN ('strict', 'balanced', 'supportive')),
  privacy_lock BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
