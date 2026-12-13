import type { ReadingAnchor, ReadingArtifact, ReadingSessionSnapshot } from '@logosai/shared/reading';

export function createSessionStatement(
  database: D1Database,
  userId: string,
  snapshot: ReadingSessionSnapshot,
  { revision, syncedAt }: { revision: number; syncedAt: number },
): D1PreparedStatement {
  const document = snapshot.document;
  return database
    .prepare(
      `INSERT INTO reading_session (
         id, user_id, title, source_text, source_type, created_at, updated_at,
         last_opened_at, active_anchor_id, revision, synced_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         source_text = excluded.source_text,
         source_type = excluded.source_type,
         updated_at = excluded.updated_at,
         last_opened_at = excluded.last_opened_at,
         active_anchor_id = excluded.active_anchor_id,
         revision = excluded.revision,
         synced_at = excluded.synced_at
       WHERE reading_session.user_id = excluded.user_id`,
    )
    .bind(
      document.id,
      userId,
      document.title,
      document.text,
      document.sourceType,
      document.createdAt,
      document.updatedAt,
      document.lastOpenedAt ?? null,
      snapshot.activeAnchorId,
      revision,
      syncedAt,
    );
}

export function createAnchorStatement(
  database: D1Database,
  anchor: ReadingAnchor,
  position: number,
): D1PreparedStatement {
  return database
    .prepare(
      `INSERT INTO reading_anchor (
         id, session_id, scope, quote, normalized_quote, quote_hash,
         start_offset, end_offset, created_at, position
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      anchor.id,
      anchor.documentId,
      anchor.scope,
      anchor.quote,
      anchor.normalizedQuote,
      anchor.quoteHash,
      anchor.startOffset,
      anchor.endOffset,
      anchor.createdAt,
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
         id, session_id, anchor_id, type, title, content, status, created_at,
         updated_at, request_id, trace_id, error_message, position
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      artifact.id,
      artifact.documentId,
      artifact.anchorId,
      artifact.type,
      artifact.title,
      artifact.content,
      artifact.status,
      artifact.createdAt,
      artifact.updatedAt,
      artifact.requestId ?? null,
      artifact.traceId ?? null,
      artifact.errorMessage ?? null,
      position,
    );
}
