-- Synthetic data compatible with the baseline schema; never use a production export here.
INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES
  ('reader-a', 'Reader A', 'a@example.invalid', 0, 100, 200),
  ('reader-b', 'Reader B', 'b@example.invalid', 0, 100, 200);

INSERT INTO account (id, accountId, providerId, userId, createdAt, updatedAt)
VALUES ('account-a', 'external-a', 'github', 'reader-a', 100, 200);

INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, userId)
VALUES ('session-a', 9999999999999, 'fixture-only-session-token', 100, 200, 'reader-a');

INSERT INTO user_settings (user_id, model, created_at, updated_at) VALUES
  ('reader-a', 'gemini-2.5-pro', 100, 200),
  ('reader-b', 'gemini-2.5-flash', 100, 200);

INSERT INTO user_provider_credential (
  user_id, provider, encrypted_api_key, api_key_iv, api_key_hint,
  encryption_key_version, created_at, updated_at
) VALUES (
  'reader-a', 'gemini', 'fixture-ciphertext', 'fixture-iv', 'test', 1, 100, 200
);

INSERT INTO reading_session (
  id, user_id, title, source_type, source_meta, active_anchor_id,
  revision, created_at, updated_at, last_opened_at, synced_at
) VALUES (
  'reading-a', 'reader-a', 'Original title', 'file',
  '{"kind":"pdf","pages":"2-7, 10"}', 'anchor-a',
  1, 1767225600000, 1767312000000, 1767398400000, 100
), (
  'reading-b', 'reader-b', 'Other reader title', 'paste',
  NULL, NULL,
  1, 1767225600000, 1767312000000, 1767398400000, 100
);

INSERT INTO reading_document_content (session_id, source_text) VALUES
  ('reading-a', 'Original source text'),
  ('reading-b', 'Other source text');

INSERT INTO workspace_preferences (
  user_id, active_document_id, analysis_language, reader_preferences, created_at, updated_at
) VALUES (
  'reader-a', 'reading-a', 'en',
  '{"fontFamily":"sans","closeReadingFontFamily":"serif","fontLinked":false,"fontSize":18,"lineSpacing":1.75,"lineWidth":760}',
  100, 200
), (
  'reader-b', 'reading-b', 'fr',
  '{"fontFamily":"serif","closeReadingFontFamily":"serif","fontLinked":true,"fontSize":18,"lineSpacing":1.75,"lineWidth":760}',
  100, 200
);

INSERT INTO reading_anchor (
  id, session_id, scope, quote, quote_hash,
  start_offset, end_offset, created_at, position
) VALUES (
  'anchor-a', 'reading-a', 'selection', 'Original', 'fixture-hash',
  0, 8, 1767225600000, 0
), (
  'anchor-doc', 'reading-a', 'document', '', 'fixture-doc-hash',
  0, 20, 1767225600000, 1
);

INSERT INTO reading_artifact (
  id, session_id, anchor_id, type, title, content, status,
  created_at, updated_at, provenance, position
) VALUES (
  'note-a', 'reading-a', 'anchor-a', 'note', 'Original note', 'Keep this note', 'draft',
  1767225600000, 1767312000000, '{"model":"gemini-2.5-pro","latencyMs":420}', 0
);
