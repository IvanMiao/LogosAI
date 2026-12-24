import type { ReadingAnchor, ReadingArtifact, ReadingSessionSnapshot } from '@logosai/shared/reading';

function toEpochMs(iso: string): number {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) {
    throw new RangeError(`Invalid ISO timestamp: ${iso}`);
  }
  return timestamp;
}

export function createSessionStatement(
  database: D1Database,
  userId: string,
  snapshot: ReadingSessionSnapshot,
  { revision, syncedAt }: { revision: number; syncedAt: number },
): D1PreparedStatement {
  const document = snapshot.document;
  const createdAt = toEpochMs(document.createdAt);
  const updatedAt = toEpochMs(document.updatedAt);
  const lastOpenedAt = toEpochMs(document.lastOpenedAt ?? document.updatedAt);
  return database
    .prepare(
      `INSERT INTO reading_session (
         id, user_id, title, source_type, source_meta, active_anchor_id,
         revision, created_at, updated_at, last_opened_at, synced_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         source_type = excluded.source_type,
         source_meta = excluded.source_meta,
         active_anchor_id = excluded.active_anchor_id,
         revision = excluded.revision,
         updated_at = excluded.updated_at,
         last_opened_at = excluded.last_opened_at,
         synced_at = excluded.synced_at
       WHERE reading_session.user_id = excluded.user_id`,
    )
    .bind(
      document.id,
      userId,
      document.title,
      document.sourceType,
      document.sourceMeta ? JSON.stringify(document.sourceMeta) : null,
      snapshot.activeAnchorId,
      revision,
      createdAt,
      updatedAt,
      lastOpenedAt,
      syncedAt,
    );
}

export function createDocumentContentStatement(
  database: D1Database,
  sessionId: string,
  sourceText: string,
): D1PreparedStatement {
  return database
    .prepare(
      `INSERT INTO reading_document_content (session_id, source_text)
       VALUES (?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         source_text = excluded.source_text`,
    )
    .bind(sessionId, sourceText);
}

export function createAnchorStatement(
  database: D1Database,
  anchor: ReadingAnchor,
  position: number,
): D1PreparedStatement {
  return database
    .prepare(
      `INSERT INTO reading_anchor (
         id, session_id, scope, quote, quote_hash,
         start_offset, end_offset, created_at, position
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      anchor.id,
      anchor.documentId,
      anchor.scope,
      anchor.quote,
      anchor.quoteHash,
      anchor.startOffset,
      anchor.endOffset,
      toEpochMs(anchor.createdAt),
      position,
    );
}

export function createArtifactStatement(
  database: D1Database,
  artifact: ReadingArtifact,
  position: number,
): D1PreparedStatement {
  return database
    .prepare(
      `INSERT INTO reading_artifact (
         id, session_id, anchor_id, type, title, content, status,
         created_at, updated_at, request_id, trace_id, error_message,
         provenance, position
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      artifact.id,
      artifact.documentId,
      artifact.anchorId,
      artifact.type,
      artifact.title,
      artifact.content,
      artifact.status,
      toEpochMs(artifact.createdAt),
      toEpochMs(artifact.updatedAt),
      artifact.requestId ?? null,
      artifact.traceId ?? null,
      artifact.errorMessage ?? null,
      artifact.provenance ? JSON.stringify(artifact.provenance) : null,
      position,
    );
}
