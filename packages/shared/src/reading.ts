export const documentSourceTypes = ['paste', 'file'] as const;
export type DocumentSourceType = typeof documentSourceTypes[number];
export const anchorScopes = ['document', 'paragraph', 'selection'] as const;
export type AnchorScope = typeof anchorScopes[number];
export const artifactTypes = ['note', 'explanation', 'translation', 'vocabulary', 'close_read'] as const;
export type ArtifactType = typeof artifactTypes[number];
export const artifactStatuses = ['draft', 'running', 'stopped', 'failed', 'complete'] as const;
export type ArtifactStatus = typeof artifactStatuses[number];

export interface PdfSourceMeta {
  kind: 'pdf';
  pages?: string;
  totalPages?: number;
  fileName?: string;
}

export interface FileSourceMeta {
  kind: 'file';
  fileName?: string;
  mimeType?: string;
}

export type DocumentSourceMeta = PdfSourceMeta | FileSourceMeta;

export interface ReadingDocument {
  id: string;
  title: string;
  text: string;
  sourceType: DocumentSourceType;
  sourceMeta?: DocumentSourceMeta;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt?: string;
}

export interface ReadingAnchor {
  id: string;
  documentId: string;
  scope: AnchorScope;
  quote: string;
  quoteHash: string;
  startOffset: number;
  endOffset: number;
  createdAt: string;
}

export interface ArtifactUsage {
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
}

export interface ArtifactProvenance {
  model?: string;
  promptVersion?: string;
  contextPolicy?: string;
  latencyMs?: number;
  usage?: ArtifactUsage;
}

export interface ReadingArtifact {
  id: string;
  documentId: string;
  anchorId: string;
  type: ArtifactType;
  title: string;
  content: string;
  status: ArtifactStatus;
  createdAt: string;
  updatedAt: string;
  requestId?: string;
  traceId?: string;
  errorMessage?: string;
  provenance?: ArtifactProvenance;
}

export interface ReadingSessionSnapshot {
  document: ReadingDocument;
  activeAnchorId: string | null;
  anchors: ReadingAnchor[];
  artifacts: ReadingArtifact[];
}

export interface StoredReadingSession extends ReadingSessionSnapshot {
  revision: number;
  syncedAt: string;
}

export const readerFontFamilies = ['serif', 'sans', 'mono'] as const;
export type ReaderFontFamily = typeof readerFontFamilies[number];
export const analysisLanguages = ['zh', 'en', 'fr', 'de', 'es', 'it', 'ja'] as const;
export type AnalysisLanguage = typeof analysisLanguages[number];

export interface ReaderPreferences {
  fontFamily: ReaderFontFamily;
  closeReadingFontFamily: ReaderFontFamily;
  fontLinked: boolean;
  fontSize: number;
  lineSpacing: number;
  lineWidth: number;
}

export interface WorkspacePreferences {
  activeDocumentId: string | null;
  readerPreferences: ReaderPreferences;
  analysisLanguage: AnalysisLanguage;
}

export interface CloudWorkspaceState {
  preferences: WorkspacePreferences;
  sessions: StoredReadingSession[];
}

export type SessionReceipt = Pick<StoredReadingSession, 'revision' | 'syncedAt'>;
