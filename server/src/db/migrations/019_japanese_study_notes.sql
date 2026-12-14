CREATE TABLE IF NOT EXISTS japanese_study_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL DEFAULT 'note' CHECK (kind IN ('note', 'phrase')),
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  japanese_text TEXT NOT NULL DEFAULT '',
  reading TEXT NOT NULL DEFAULT '',
  romaji TEXT NOT NULL DEFAULT '',
  meaning TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_japanese_study_notes_user_updated
  ON japanese_study_notes(user_id, updated_at DESC);
