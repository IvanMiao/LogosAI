PRAGMA foreign_keys = ON;

-- Application-owned account preferences. Evolving model IDs are validated at
-- the Worker boundary against the shared registry.
CREATE TABLE user_settings (
  user_id TEXT NOT NULL PRIMARY KEY
    REFERENCES "user" (id) ON DELETE CASCADE,
  model TEXT NOT NULL DEFAULT 'gemini-2.5-flash'
    CHECK (length(trim(model)) > 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Encrypted per-provider BYOK credentials. Plaintext never reaches D1; only the
-- final four characters are persisted as a display hint.
CREATE TABLE user_provider_credential (
  user_id TEXT NOT NULL
    REFERENCES "user" (id) ON DELETE CASCADE,
  provider TEXT NOT NULL
    CHECK (length(trim(provider)) > 0),
  encrypted_api_key TEXT NOT NULL
    CHECK (length(trim(encrypted_api_key)) > 0),
  api_key_iv TEXT NOT NULL
    CHECK (length(trim(api_key_iv)) > 0),
  api_key_hint TEXT NOT NULL
    CHECK (length(trim(api_key_hint)) > 0),
  encryption_key_version INTEGER NOT NULL DEFAULT 1
    CHECK (encryption_key_version >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, provider)
);

-- A reading session is the durable metadata and concurrency root of a document.
-- Large source text lives in reading_document_content so metadata and revision
-- queries never traverse overflow pages.
CREATE TABLE reading_session (
  id TEXT NOT NULL PRIMARY KEY
    CHECK (length(trim(id)) > 0),
  user_id TEXT NOT NULL
    REFERENCES "user" (id) ON DELETE CASCADE,
  title TEXT NOT NULL
    CHECK (length(title) BETWEEN 1 AND 160),
  source_type TEXT NOT NULL
    CHECK (length(trim(source_type)) > 0),
  source_meta TEXT
    CHECK (source_meta IS NULL OR json_valid(source_meta)),
  active_anchor_id TEXT,
  revision INTEGER NOT NULL DEFAULT 1
    CHECK (revision >= 1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_opened_at INTEGER NOT NULL,
  synced_at INTEGER NOT NULL
);

CREATE INDEX reading_session_user_recency_idx
  ON reading_session (user_id, last_opened_at DESC, updated_at DESC);

CREATE TABLE reading_document_content (
  session_id TEXT NOT NULL PRIMARY KEY
    REFERENCES reading_session (id) ON DELETE CASCADE,
  source_text TEXT NOT NULL
    CHECK (length(source_text) > 0)
);

-- Abort the entire aggregate-replacement batch when another writer won.
CREATE TRIGGER reading_session_revision_update
BEFORE UPDATE ON reading_session
WHEN NEW.revision != OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'READING_REVISION_CONFLICT');
END;

CREATE TRIGGER reading_session_revision_insert
AFTER INSERT ON reading_session
WHEN NEW.revision != 1
BEGIN
  SELECT RAISE(ABORT, 'READING_REVISION_CONFLICT');
END;

-- Reader UI preferences stay isolated from encrypted credentials.
CREATE TABLE workspace_preferences (
  user_id TEXT NOT NULL PRIMARY KEY
    REFERENCES "user" (id) ON DELETE CASCADE,
  active_document_id TEXT
    REFERENCES reading_session (id) ON DELETE SET NULL,
  analysis_language TEXT NOT NULL DEFAULT 'en'
    CHECK (length(trim(analysis_language)) > 0),
  reader_preferences TEXT NOT NULL
    DEFAULT '{"fontFamily":"serif","closeReadingFontFamily":"serif","fontLinked":true,"fontSize":18,"lineSpacing":1.75,"lineWidth":760}'
    CHECK (json_valid(reader_preferences)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX workspace_preferences_active_document_idx
  ON workspace_preferences (active_document_id)
  WHERE active_document_id IS NOT NULL;

-- Anchors preserve source positions for passages and whole-document close reads.
CREATE TABLE reading_anchor (
  id TEXT NOT NULL PRIMARY KEY
    CHECK (length(trim(id)) > 0),
  session_id TEXT NOT NULL
    REFERENCES reading_session (id) ON DELETE CASCADE,
  scope TEXT NOT NULL
    CHECK (length(trim(scope)) > 0),
  quote TEXT NOT NULL,
  quote_hash TEXT NOT NULL
    CHECK (length(trim(quote_hash)) > 0),
  start_offset INTEGER NOT NULL
    CHECK (start_offset >= 0),
  end_offset INTEGER NOT NULL
    CHECK (end_offset > start_offset),
  created_at INTEGER NOT NULL,
  position INTEGER NOT NULL
    CHECK (position >= 0),
  CHECK (scope = 'document' OR length(quote) > 0),
  UNIQUE (session_id, id)
);

CREATE INDEX reading_anchor_session_position_idx
  ON reading_anchor (session_id, position);

-- Artifacts cover notes and AI-produced entries linked to an anchor in the same session.
CREATE TABLE reading_artifact (
  id TEXT NOT NULL PRIMARY KEY
    CHECK (length(trim(id)) > 0),
  session_id TEXT NOT NULL
    REFERENCES reading_session (id) ON DELETE CASCADE,
  anchor_id TEXT NOT NULL,
  type TEXT NOT NULL
    CHECK (length(trim(type)) > 0),
  title TEXT NOT NULL
    CHECK (length(title) BETWEEN 1 AND 160),
  content TEXT NOT NULL,
  status TEXT NOT NULL
    CHECK (length(trim(status)) > 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  request_id TEXT,
  trace_id TEXT,
  error_message TEXT,
  provenance TEXT
    CHECK (provenance IS NULL OR json_valid(provenance)),
  position INTEGER NOT NULL
    CHECK (position >= 0),
  FOREIGN KEY (session_id, anchor_id)
    REFERENCES reading_anchor (session_id, id) ON DELETE CASCADE
);

CREATE INDEX reading_artifact_session_position_idx
  ON reading_artifact (session_id, position);
CREATE INDEX reading_artifact_anchor_idx
  ON reading_artifact (anchor_id);
CREATE INDEX reading_artifact_request_idx
  ON reading_artifact (request_id)
  WHERE request_id IS NOT NULL;
