import type { PdfImport } from '@/features/pdf/pdf-selection';
import { exceedsRowBudget } from '@/features/reading/reading-capacity';
import { ROW_SIZE_ERROR } from '@logosai/shared/reading-limits';
import { useCallback, useMemo, useState } from 'react';
import type { WorkspaceDocument } from '@/features/reading';
import {
  createWorkspaceDocument,
  isSupportedTextFile,
} from '@/features/reading/reading-core';
import {
  listLibraryDocuments,
} from '@/features/reading/reading-library';
import {
  addDocument as addWorkspaceDocument,
  closeDocument,
  openDocument as openWorkspaceDocument,
  renameDocument as renameWorkspaceDocument,
} from '@/features/reading/reading-workspace';
import { getActiveDocument } from '@/features/reading/reading-storage';
import type { ImportState } from './workspace-types';
import type { ReadingWorkspaceStore } from './useReadingWorkspace';

interface ReadingLibrary {
  activeDocument: WorkspaceDocument | null;
  documents: WorkspaceDocument[];
  importState: ImportState;
  setPasteText: (text: string) => void;
  setSessionTitle: (title: string) => void;
  importPdf: (selection: PdfImport) => boolean;
  importPastedText: () => boolean;
  importTextFile: (file: File | null, signal?: AbortSignal) => Promise<boolean>;
  openDocument: (documentId: string) => boolean;
  renameDocument: (documentId: string, title: string) => void;
  startNewDocument: () => boolean;
}

export function useReadingLibrary(store: ReadingWorkspaceStore): ReadingLibrary {
  const { commit, state } = store;
  const { documentLibrary } = state;
  const [importState, setImportState] = useState<ImportState>({
    pasteText: '',
    sessionTitle: '',
    importError: '',
  });
  const activeDocument = getActiveDocument(documentLibrary);
  const documents = useMemo(() => listLibraryDocuments(documentLibrary), [documentLibrary]);

  const addDocument = useCallback((document: WorkspaceDocument): boolean => {
    if (exceedsRowBudget(document.text)) {
      setImportState(current => ({ ...current, importError: ROW_SIZE_ERROR }));
      return false;
    }
    return commit((current) => addWorkspaceDocument(current, document));
  }, [commit]);

  const setPasteText = useCallback((text: string) => {
    setImportState((current) => ({ ...current, pasteText: text, importError: '' }));
  }, []);

  const setSessionTitle = useCallback((title: string) => {
    setImportState((current) => ({ ...current, sessionTitle: title, importError: '' }));
  }, []);

  const importPdf = useCallback(({ text, title, pages }: PdfImport): boolean => {
    const document = createWorkspaceDocument(text, 'file', title, importState.sessionTitle);
    const added = addDocument({ ...document, sourceMeta: { kind: 'pdf', pages } });
    if (added) setImportState({ pasteText: '', sessionTitle: '', importError: '' });
    return added;
  }, [addDocument, importState.sessionTitle]);

  const importPastedText = useCallback((): boolean => {
    const text = importState.pasteText.trim();
    if (!text) {
      setImportState((current) => ({ ...current, importError: 'Paste some text before importing.' }));
      return false;
    }
    const added = addDocument(createWorkspaceDocument(
      text,
      'paste',
      'Untitled document',
      importState.sessionTitle,
    ));
    if (added) setImportState({ pasteText: '', sessionTitle: '', importError: '' });
    return added;
  }, [addDocument, importState.pasteText, importState.sessionTitle]);

  const importTextFile = useCallback(async (file: File | null, signal?: AbortSignal): Promise<boolean> => {
    if (!file || signal?.aborted) return false;
    const result = await readTextFile(file);
    if (signal?.aborted) return false;
    if ('error' in result) {
      setImportState(current => ({ ...current, importError: result.error }));
      return false;
    }
    const added = addDocument(createWorkspaceDocument(
      result.text,
      'file',
      file.name,
      importState.sessionTitle,
    ));
    if (added) setImportState({ pasteText: '', sessionTitle: '', importError: '' });
    return added;
  }, [addDocument, importState.sessionTitle]);

  const openDocument = useCallback((documentId: string): boolean => (
    commit((current) => openWorkspaceDocument(current, documentId))
  ), [commit]);

  const renameDocument = useCallback((documentId: string, title: string): void => {
    commit((current) => renameWorkspaceDocument(current, documentId, title));
  }, [commit]);

  const startNewDocument = useCallback((): boolean => (
    commit((current) => closeDocument(current))
  ), [commit]);

  return {
    activeDocument,
    documents,
    importState,
    setPasteText,
    setSessionTitle,
    importPastedText,
    importPdf,
    importTextFile,
    openDocument,
    renameDocument,
    startNewDocument,
  };
}

async function readTextFile(file: File): Promise<{ text: string } | { error: string }> {
  if (!isSupportedTextFile(file.name)) {
    return {
      error: `Could not import ${file.name}. Only .txt, .md, and .pdf files are supported. Choose another file, or paste the text above.`,
    };
  }
  try {
    const text = (await file.text()).trim();
    return text ? { text } : { error: 'The selected file is empty. Choose another file, or paste the text above.' };
  } catch {
    return { error: `Could not read ${file.name}. Try opening it again, or paste the text above.` };
  }
}
