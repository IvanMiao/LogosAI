import assert from 'node:assert/strict';

export async function assertMigratedFixture(database) {
  const [settings, credentials, preferences, reading, anchor, note, auth] = await database.query(`
    SELECT user_id, model, created_at, updated_at
      FROM user_settings ORDER BY user_id;
    SELECT user_id, provider, encrypted_api_key, api_key_iv, api_key_hint, encryption_key_version
      FROM user_provider_credential ORDER BY user_id, provider;
    SELECT user_id, active_document_id, analysis_language, reader_preferences
      FROM workspace_preferences ORDER BY user_id;
    SELECT s.id, s.title, c.source_text, s.source_meta, s.active_anchor_id, s.revision
      FROM reading_session AS s
      JOIN reading_document_content AS c ON c.session_id = s.id
      ORDER BY s.id;
    SELECT id, session_id, scope, quote, start_offset, end_offset
      FROM reading_anchor ORDER BY id;
    SELECT id, session_id, anchor_id, content, status, provenance
      FROM reading_artifact ORDER BY id;
    SELECT s.userId, s.token, a.providerId, a.accountId FROM "session" s
      JOIN account a ON s.userId = a.userId;
  `);
  assert.deepEqual(settings, [
    { user_id: 'reader-a', model: 'gemini-2.5-pro', created_at: 100, updated_at: 200 },
    { user_id: 'reader-b', model: 'gemini-2.5-flash', created_at: 100, updated_at: 200 },
  ]);
  assert.deepEqual(credentials, [
    { user_id: 'reader-a', provider: 'gemini', encrypted_api_key: 'fixture-ciphertext',
      api_key_iv: 'fixture-iv', api_key_hint: 'test', encryption_key_version: 1 },
  ]);
  assert.deepEqual(preferences, [
    { user_id: 'reader-a', active_document_id: 'reading-a', analysis_language: 'en',
      reader_preferences: '{"fontFamily":"sans","closeReadingFontFamily":"serif","fontLinked":false,"fontSize":18,"lineSpacing":1.75,"lineWidth":760}' },
    { user_id: 'reader-b', active_document_id: 'reading-b', analysis_language: 'fr',
      reader_preferences: '{"fontFamily":"serif","closeReadingFontFamily":"serif","fontLinked":true,"fontSize":18,"lineSpacing":1.75,"lineWidth":760}' },
  ]);
  assert.deepEqual(reading, [
    { id: 'reading-a', title: 'Original title', source_text: 'Original source text',
      source_meta: '{"kind":"pdf","pages":"2-7, 10"}', active_anchor_id: 'anchor-a', revision: 1 },
    { id: 'reading-b', title: 'Other reader title', source_text: 'Other source text',
      source_meta: null, active_anchor_id: null, revision: 1 },
  ]);
  assert.deepEqual(anchor, [
    { id: 'anchor-a', session_id: 'reading-a', scope: 'selection', quote: 'Original', start_offset: 0, end_offset: 8 },
    { id: 'anchor-doc', session_id: 'reading-a', scope: 'document', quote: '', start_offset: 0, end_offset: 20 },
  ]);
  assert.deepEqual(note, [{ id: 'note-a', session_id: 'reading-a', anchor_id: 'anchor-a',
    content: 'Keep this note', status: 'draft', provenance: '{"model":"gemini-2.5-pro","latencyMs":420}' }]);
  assert.deepEqual(auth, [{ userId: 'reader-a', token: 'fixture-only-session-token',
    providerId: 'github', accountId: 'external-a' }]);
}

export async function assertDatabaseConstraints(database) {
  await database.expectFailure("UPDATE reading_session SET revision = revision WHERE id = 'reading-a'",
    /READING_REVISION_CONFLICT/);
  await database.expectFailure(`INSERT INTO reading_session (
    id, user_id, title, source_type, created_at, updated_at, last_opened_at, revision, synced_at
  ) VALUES ('invalid-revision', 'reader-a', 'Title', 'paste', 1, 1, 1, 2, 100)`,
  /READING_REVISION_CONFLICT/);
  await database.query("UPDATE reading_session SET revision = revision + 1 WHERE id = 'reading-a'");

  await database.expectFailure("UPDATE user_settings SET model = '' WHERE user_id = 'reader-a'",
    /CHECK constraint failed/);
  await database.expectFailure(`INSERT INTO user_provider_credential (
    user_id, provider, encrypted_api_key, api_key_iv, api_key_hint, encryption_key_version, created_at, updated_at
  ) VALUES ('reader-a', 'openai', 'cipher', 'iv', 'hint', 0, 1, 1)`, /CHECK constraint failed/);
  await database.expectFailure("UPDATE workspace_preferences SET reader_preferences = '{bad' WHERE user_id = 'reader-a'",
    /CHECK constraint failed/);
  await database.expectFailure(`INSERT INTO reading_session (
    id, user_id, title, source_type, source_meta, created_at, updated_at, last_opened_at, revision, synced_at
  ) VALUES ('bad-meta', 'reader-a', 'Title', 'file', '{bad', 1, 1, 1, 1, 1)`, /CHECK constraint failed/);
  await database.expectFailure(`INSERT INTO reading_anchor (
    id, session_id, scope, quote, quote_hash, start_offset, end_offset, created_at, position
  ) VALUES ('empty-selection', 'reading-a', 'selection', '', 'hash', 0, 1, 1, 9)`, /CHECK constraint failed/);
  await database.expectFailure(`INSERT INTO reading_artifact (
    id, session_id, anchor_id, type, title, content, status, created_at, updated_at, provenance, position
  ) VALUES ('bad-prov', 'reading-a', 'anchor-a', 'note', 'T', 'C', 'draft', 1, 1, '{bad', 1)`, /CHECK constraint failed/);

  await database.expectFailure(`INSERT INTO reading_artifact (
    id, session_id, anchor_id, type, title, content, status, created_at, updated_at, position
  ) VALUES ('cross-session', 'reading-b', 'anchor-a', 'note', 'T', 'C', 'draft', 1, 1, 0)`,
  /FOREIGN KEY constraint failed/);
  await database.expectFailure(`INSERT INTO account (id, accountId, providerId, userId, createdAt, updatedAt)
    VALUES ('account-dup', 'external-a', 'github', 'reader-b', 100, 200)`, /UNIQUE constraint failed/);
  await database.expectFailure(`INSERT INTO user_settings (user_id, created_at, updated_at)
    VALUES ('missing-user', 100, 200)`, /FOREIGN KEY constraint failed/);

  await database.query("DELETE FROM reading_session WHERE id = 'reading-b'");
  const [clearedPref] = await database.query(
    "SELECT active_document_id FROM workspace_preferences WHERE user_id = 'reader-b'",
  );
  assert.deepEqual(clearedPref, [{ active_document_id: null }]);

  await database.query("DELETE FROM \"user\" WHERE id = 'reader-a'");
  const remaining = await database.query(`
    SELECT id FROM "user";
    SELECT user_id FROM user_settings;
    SELECT user_id FROM user_provider_credential;
    SELECT user_id FROM workspace_preferences;
    SELECT id FROM "session";
    SELECT id FROM account;
    SELECT id FROM reading_session;
    SELECT session_id FROM reading_document_content;
    SELECT id FROM reading_anchor;
    SELECT id FROM reading_artifact;
    PRAGMA foreign_key_check;
  `);
  assert.deepEqual(remaining, [
    [{ id: 'reader-b' }],
    [{ user_id: 'reader-b' }],
    [],
    [{ user_id: 'reader-b' }],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
  ]);
}
