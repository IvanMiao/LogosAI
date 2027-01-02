import { readStoredAnchors, writeStoredAnchors } from '@/features/anchors';
import { readStoredArtifacts, writeStoredArtifacts } from '@/features/artifacts';
import type { LocalWorkspaceState } from './reading-cloud-state';
import {
  readStoredAnalysisLanguage,
  readStoredDocumentLibrary,
  readStoredReaderPreferences,
  writeStoredAnalysisLanguage,
  writeStoredDocumentLibrary,
  writeStoredReaderPreferences,
} from './reading-storage';

export function readLocalWorkspace(userId: string): LocalWorkspaceState {
  return {
    documentLibrary: readStoredDocumentLibrary(userId),
    anchorStorage: readStoredAnchors(userId),
    artifactStorage: readStoredArtifacts(userId),
    readerPreferences: readStoredReaderPreferences(userId),
    analysisLanguage: readStoredAnalysisLanguage(userId),
  };
}

export function writeLocalWorkspace(
  previous: LocalWorkspaceState,
  next: LocalWorkspaceState,
  userId: string,
): boolean {
  const undo: Array<() => boolean> = [];
  function save<K extends keyof LocalWorkspaceState>(
    key: K, write: (value: LocalWorkspaceState[K], scope: string) => boolean,
  ): boolean {
    if (previous[key] === next[key]) return true;
    if (!write(next[key], userId)) return false;
    undo.push(() => write(previous[key], userId));
    return true;
  }

  const saved = save('documentLibrary', writeStoredDocumentLibrary)
    && save('anchorStorage', writeStoredAnchors)
    && save('artifactStorage', writeStoredArtifacts)
    && save('readerPreferences', writeStoredReaderPreferences)
    && save('analysisLanguage', writeStoredAnalysisLanguage);
  // localStorage has no transactions. Restore earlier writes where possible.
  if (!saved) {
    for (const restore of undo.reverse()) restore();
  }
  return saved;
}
