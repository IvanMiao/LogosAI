import {
  documentSourceTypes, anchorScopes, artifactTypes, artifactStatuses, readerFontFamilies, analysisLanguages,
} from './reading';
import type {
  ArtifactProvenance, CloudWorkspaceState, DocumentSourceMeta, ReadingDocument, ReadingAnchor, ReadingArtifact,
  WorkspacePreferences, StoredReadingSession, SessionReceipt,
} from './reading';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function strings(value: Record<string, unknown>, fields: string[]) {
  return fields.every(field => typeof value[field] === 'string');
}

function optionalStrings(value: Record<string, unknown>, fields: string[]) {
  return fields.every(field => value[field] === undefined || typeof value[field] === 'string');
}

function optionalNonNegativeIntegers(value: Record<string, unknown>, fields: string[]) {
  return fields.every(field => value[field] === undefined
    || (typeof value[field] === 'number' && Number.isSafeInteger(value[field]) && value[field] >= 0));
}

function oneOf(value: unknown, choices: readonly string[]) {
  return typeof value === 'string' && choices.includes(value);
}

export function isDocumentSourceMeta(value: unknown): value is DocumentSourceMeta {
  if (!record(value)) return false;
  if (value.kind === 'pdf') {
    return optionalStrings(value, ['pages', 'fileName'])
      && optionalNonNegativeIntegers(value, ['totalPages']);
  }
  if (value.kind === 'file') {
    return optionalStrings(value, ['fileName', 'mimeType']);
  }
  return false;
}

export function isArtifactProvenance(value: unknown): value is ArtifactProvenance {
  if (!record(value)) return false;
  if (!optionalStrings(value, ['model', 'promptVersion', 'contextPolicy'])) return false;
  if (!optionalNonNegativeIntegers(value, ['latencyMs'])) return false;
  if (value.usage === undefined) return true;
  return record(value.usage)
    && optionalNonNegativeIntegers(value.usage, ['inputTokens', 'outputTokens', 'thinkingTokens']);
}

export function isReadingDocument(value: unknown): value is ReadingDocument {
  return record(value) && strings(value, ['id', 'title', 'text', 'createdAt', 'updatedAt'])
    && optionalStrings(value, ['lastOpenedAt'])
    && (value.sourceMeta === undefined || isDocumentSourceMeta(value.sourceMeta))
    && oneOf(value.sourceType, documentSourceTypes);
}

export function isReadingAnchor(value: unknown): value is ReadingAnchor {
  return record(value) && strings(value, ['id', 'documentId', 'quote', 'quoteHash', 'createdAt'])
    && oneOf(value.scope, anchorScopes)
    && Number.isSafeInteger(value.startOffset) && Number.isSafeInteger(value.endOffset);
}

export function isReadingArtifact(value: unknown): value is ReadingArtifact {
  return record(value) && strings(value, ['id', 'documentId', 'anchorId', 'title', 'content', 'createdAt', 'updatedAt'])
    && oneOf(value.type, artifactTypes)
    && oneOf(value.status, artifactStatuses)
    && optionalStrings(value, ['requestId', 'traceId', 'errorMessage'])
    && (value.provenance === undefined || isArtifactProvenance(value.provenance));
}

function isReaderPreferences(value: unknown) {
  return record(value) && oneOf(value.fontFamily, readerFontFamilies) && oneOf(value.closeReadingFontFamily, readerFontFamilies)
    && typeof value.fontLinked === 'boolean' && Number.isFinite(value.fontSize)
    && Number.isFinite(value.lineSpacing) && Number.isFinite(value.lineWidth);
}

export function isPreferencesResponse(value: unknown): value is { preferences: WorkspacePreferences } {
  if (!record(value) || !record(value.preferences)) return false;
  const { activeDocumentId, readerPreferences, analysisLanguage } = value.preferences;
  return (activeDocumentId === null || typeof activeDocumentId === 'string')
    && isReaderPreferences(readerPreferences)
    && oneOf(analysisLanguage, analysisLanguages);
}

export function isSessionReceipt(value: unknown): value is SessionReceipt {
  return record(value) && typeof value.revision === 'number' && Number.isSafeInteger(value.revision)
    && value.revision > 0 && typeof value.syncedAt === 'string' && Number.isFinite(Date.parse(value.syncedAt));
}

function isSession(value: unknown): value is StoredReadingSession {
  if (!record(value)) return false;
  const { document, anchors, artifacts, activeAnchorId } = value;
  if (!isSessionReceipt(value) || !isReadingDocument(document)) return false;
  if (!Array.isArray(anchors) || !Array.isArray(artifacts)) return false;
  return validEntries(anchors, artifacts, document.id, activeAnchorId);
}

function validEntries(anchors: unknown[], artifacts: unknown[], documentId: string, activeAnchorId: unknown) {
  const ids = new Set<string>();
  for (const anchor of anchors) {
    if (!isReadingAnchor(anchor) || anchor.documentId !== documentId || ids.has(anchor.id)) return false;
    ids.add(anchor.id);
  }
  if (activeAnchorId !== null && (typeof activeAnchorId !== 'string' || !ids.has(activeAnchorId))) return false;
  return artifacts.every((item: unknown) => isReadingArtifact(item) && item.documentId === documentId
    && ids.has(item.anchorId) && !('thinking' in item) && !('stage' in item));
}

export function isCloudWorkspace(value: unknown): value is CloudWorkspaceState {
  if (!record(value)) return false;
  const sessions: unknown = value.sessions;
  if (!isPreferencesResponse(value) || !Array.isArray(sessions)) return false;
  return sessions.every(isSession) && new Set(sessions.map(session => session.document.id)).size === sessions.length;
}
