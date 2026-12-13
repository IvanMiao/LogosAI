import type { ReadingDocument as WorkspaceDocument } from '@logosai/shared/reading';
export type {
  DocumentSourceType, ReaderFontFamily, AnalysisLanguage, ReaderPreferences,
  ReadingDocument as WorkspaceDocument,
} from '@logosai/shared/reading';

export interface WorkspaceDocumentLibrary {
  activeDocumentId: string | null;
  documentsById: Record<string, WorkspaceDocument>;
}

export interface ReadingSessionStats {
  selectionCount: number;
  entryCount: number;
}
