import { ApiError } from '../http/api-error';
import {
  ArtifactProvenanceSchema,
  DocumentSourceMetaSchema,
} from './reading-schema';
import {
  createAnchorStatement,
  createArtifactStatement,
  createDocumentContentStatement,
  createSessionStatement,
} from './reading-statements';
import type {
  ArtifactProvenance,
  DocumentSourceMeta,
  ReadingAnchor,
  ReadingArtifact,
  ReadingDocument,
  ReadingSessionSnapshot,
  StoredReadingSession,
} from '@logosai/shared/reading';

interface SessionRow {
  id: string;
  title: string;
  source_text: string;
  source_type: ReadingDocument['sourceType'];
  source_meta: string | null;
  created_at: number;
  updated_at: number;
  last_opened_at: number;
  active_anchor_id: string | null;
  revision: number;
  synced_at: number;
}

interface AnchorRow {
  id: string;
  session_id: string;
  scope: ReadingAnchor['scope'];
  quote: string;
  quote_hash: string;
  start_offset: number;
  end_offset: number;
  created_at: number;
}

interface ArtifactRow {
  id: string;
  session_id: string;
  anchor_id: string;
  type: ReadingArtifact['type'];
  title: string;
  content: string;
  status: ReadingArtifact['status'];
  created_at: number;
  updated_at: number;
  request_id: string | null;
  trace_id: string | null;
  error_message: string | null;
  provenance: string | null;
}

function parseJsonField<T>(
  raw: string | null,
  parse: (value: unknown) => { success: true; data: T } | { success: false },
): T | undefined {
  if (!raw) return undefined;
  try {
    const result = parse(JSON.parse(raw));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

function mapDocument(row: SessionRow): ReadingDocument {
  const sourceMeta: DocumentSourceMeta | undefined = parseJsonField(
    row.source_meta,
    (value) => DocumentSourceMetaSchema.safeParse(value),
  );
  return {
    id: row.id,
    title: row.title,
    text: row.source_text,
    sourceType: row.source_type,
    ...(sourceMeta ? { sourceMeta } : {}),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    lastOpenedAt: new Date(row.last_opened_at).toISOString(),
  };
}

function mapAnchor(row: AnchorRow): ReadingAnchor {
  return {
    id: row.id,
    documentId: row.session_id,
    scope: row.scope,
    quote: row.quote,
    quoteHash: row.quote_hash,
    startOffset: row.start_offset,
    endOffset: row.end_offset,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapArtifact(row: ArtifactRow): ReadingArtifact {
  const provenance: ArtifactProvenance | undefined = parseJsonField(
    row.provenance,
    (value) => ArtifactProvenanceSchema.safeParse(value),
  );
  return {
    id: row.id,
    documentId: row.session_id,
    anchorId: row.anchor_id,
    type: row.type,
    title: row.title,
    content: row.content,
    status: row.status === 'running' ? 'stopped' : row.status,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    ...(row.request_id ? { requestId: row.request_id } : {}),
    ...(row.trace_id ? { traceId: row.trace_id } : {}),
    ...(row.error_message ? { errorMessage: row.error_message } : {}),
    ...(provenance ? { provenance } : {}),
  };
}

function groupBySession<Row extends { session_id: string }>(
  rows: Row[],
): Map<string, Row[]> {
  const grouped = new Map<string, Row[]>();
  for (const row of rows) {
    const sessionRows = grouped.get(row.session_id) ?? [];
    sessionRows.push(row);
    grouped.set(row.session_id, sessionRows);
  }
  return grouped;
}

export async function listReadingSessions(
  database: D1Database,
  userId: string,
): Promise<StoredReadingSession[]> {
  const sessionResult = await database
    .prepare(
      `SELECT s.id, s.title, c.source_text, s.source_type, s.source_meta,
              s.created_at, s.updated_at, s.last_opened_at,
              s.active_anchor_id, s.revision, s.synced_at
         FROM reading_session AS s
         JOIN reading_document_content AS c ON c.session_id = s.id
        WHERE s.user_id = ?
        ORDER BY s.last_opened_at DESC, s.updated_at DESC`,
    )
    .bind(userId)
    .all<SessionRow>();
  const sessions = sessionResult.results;
  if (sessions.length === 0) {
    return [];
  }

  const [anchorResult, artifactResult] = await Promise.all([
    listAnchors(database, userId),
    listArtifacts(database, userId),
  ]);
  const anchorsBySession = groupBySession(anchorResult);
  const artifactsBySession = groupBySession(artifactResult);

  return sessions.map((session) => ({
    document: mapDocument(session),
    activeAnchorId: session.active_anchor_id,
    anchors: (anchorsBySession.get(session.id) ?? []).map(mapAnchor),
    artifacts: (artifactsBySession.get(session.id) ?? []).map(mapArtifact),
    revision: session.revision,
    syncedAt: new Date(session.synced_at).toISOString(),
  }));
}

async function listAnchors(
  database: D1Database,
  userId: string,
): Promise<AnchorRow[]> {
  const result = await database
    .prepare(
      `SELECT a.id, a.session_id, a.scope, a.quote,
              a.quote_hash, a.start_offset, a.end_offset, a.created_at
         FROM reading_anchor AS a
         JOIN reading_session AS s ON s.id = a.session_id
        WHERE s.user_id = ?
        ORDER BY a.position ASC`,
    )
    .bind(userId)
    .all<AnchorRow>();
  return result.results;
}

async function listArtifacts(
  database: D1Database,
  userId: string,
): Promise<ArtifactRow[]> {
  const result = await database
    .prepare(
      `SELECT e.id, e.session_id, e.anchor_id, e.type, e.title, e.content,
              e.status, e.created_at, e.updated_at, e.request_id, e.trace_id,
              e.error_message, e.provenance
         FROM reading_artifact AS e
         JOIN reading_session AS s ON s.id = e.session_id
        WHERE s.user_id = ?
        ORDER BY e.position ASC`,
    )
    .bind(userId)
    .all<ArtifactRow>();
  return result.results;
}

async function assertSessionOwnership(
  database: D1Database,
  sessionId: string,
  userId: string,
): Promise<number | null> {
  const row = await database
    .prepare('SELECT user_id, revision FROM reading_session WHERE id = ?')
    .bind(sessionId)
    .first<{ user_id: string; revision: number }>();

  if (row && row.user_id !== userId) {
    throw new ApiError(404, 'SESSION_NOT_FOUND', 'Reading session not found.');
  }
  return row?.revision ?? null;
}

export async function saveReadingSession(
  database: D1Database,
  userId: string,
  snapshot: ReadingSessionSnapshot,
  expectedRevision: number,
): Promise<{ revision: number; syncedAt: string }> {
  const currentRevision = await assertSessionOwnership(
    database,
    snapshot.document.id,
    userId,
  );
  if ((currentRevision ?? 0) !== expectedRevision) throw revisionConflict();
  const revision = expectedRevision + 1;
  const syncedAt = Date.now();
  const sessionId = snapshot.document.id;
  const statements = [
    createSessionStatement(database, userId, snapshot, { revision, syncedAt }),
    createDocumentContentStatement(database, sessionId, snapshot.document.text),
    database.prepare(
      `DELETE FROM reading_artifact
        WHERE session_id IN (
          SELECT id FROM reading_session WHERE id = ? AND user_id = ?
        )`,
    ).bind(sessionId, userId),
    database.prepare(
      `DELETE FROM reading_anchor
        WHERE session_id IN (
          SELECT id FROM reading_session WHERE id = ? AND user_id = ?
        )`,
    ).bind(sessionId, userId),
    ...snapshot.anchors.map((anchor, index) => (
      createAnchorStatement(database, anchor, index)
    )),
    ...snapshot.artifacts.map((artifact, index) => (
      createArtifactStatement(database, artifact, index)
    )),
  ];

  try {
    await database.batch(statements);
  } catch (error) {
    const message = String(error);
    if (message.includes('READING_REVISION_CONFLICT')) throw revisionConflict();
    if (message.includes('UNIQUE constraint failed')) {
      throw new ApiError(409, 'READING_ID_CONFLICT', 'An anchor or entry ID is already used by another reading.');
    }
    throw error;
  }
  return { revision, syncedAt: new Date(syncedAt).toISOString() };
}

function revisionConflict(): ApiError {
  return new ApiError(409, 'READING_REVISION_CONFLICT',
    'This reading changed elsewhere. Retry cloud sync to keep both versions.');
}

export async function deleteReadingSession(
  database: D1Database,
  userId: string,
  sessionId: string,
  expectedRevision: number,
): Promise<boolean> {
  const result = await database
    .prepare('DELETE FROM reading_session WHERE id = ? AND user_id = ? AND revision = ?')
    .bind(sessionId, userId, expectedRevision)
    .run();
  if (!result.meta.changes && await assertSessionOwnership(database, sessionId, userId) !== null) {
    throw revisionConflict();
  }
  return result.meta.changes > 0;
}
