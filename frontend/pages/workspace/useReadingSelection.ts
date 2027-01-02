import { exceedsRowBudget } from '@/features/reading/reading-capacity';
import { ROW_SIZE_ERROR } from '@logosai/shared/reading-limits';
import { useCallback, useState } from 'react';
import {
  createAnchorFromSelection,
  getActiveAnchor,
  getActiveAnchorIdForDocument,
  getAnchorsForDocument,
  type AnchorStorageState,
  type TextAnchor,
} from '@/features/anchors';
import type { WorkspaceDocument } from '@/features/reading';
import {
  activateAnchor as activateWorkspaceAnchor,
  setActiveAnchor as setWorkspaceActiveAnchor,
} from '@/features/reading/reading-workspace';
import type { ReadingWorkspaceStore } from './useReadingWorkspace';
import type { PendingSelection, SelectionToolbarPlacement } from './workspace-types';

interface UseReadingSelectionInput {
  store: ReadingWorkspaceStore;
  activeDocument: WorkspaceDocument | null;
}

interface ReadingSelection {
  anchorStorage: AnchorStorageState;
  activeAnchor: TextAnchor | null;
  activeAnchorId: string | null;
  anchors: TextAnchor[];
  selectionToolbarPlacement: SelectionToolbarPlacement | null;
  showSelectionActions: (
    selection: PendingSelection,
    placement: SelectionToolbarPlacement,
  ) => void;
  dismissSelectionToolbar: () => void;
  resetSelectionState: () => void;
  confirmPendingSelection: (onError: (message: string) => void) => TextAnchor | null;
  setActiveAnchorId: (anchorId: string) => boolean;
  clearActiveAnchor: () => void;
  activateAnchor: (anchor: TextAnchor) => void;
}

export function useReadingSelection({
  store,
  activeDocument,
}: UseReadingSelectionInput): ReadingSelection {
  const { commit, state } = store;
  const anchorStorage = state.anchorStorage;
  const [pending, setPending] = useState<{
    selection: PendingSelection;
    placement: SelectionToolbarPlacement;
    documentId: string;
  } | null>(null);
  const documentId = activeDocument?.id;
  const currentSelection = pending?.documentId === documentId ? pending : null;
  const pendingSelection = currentSelection?.selection;
  const activeAnchorId = getActiveAnchorIdForDocument(anchorStorage, activeDocument?.id);
  const activeAnchor = getActiveAnchor(anchorStorage.anchorsById, activeAnchorId, activeDocument?.id);
  const anchors = getAnchorsForDocument(anchorStorage.anchorsById, activeDocument?.id);

  const showSelectionActions = useCallback((
    selection: PendingSelection,
    placement: SelectionToolbarPlacement,
  ) => {
    if (documentId) setPending({ selection, placement, documentId });
  }, [documentId]);

  const dismissSelectionToolbar = useCallback(() => {
    setPending(null);
  }, []);

  const confirmPendingSelection = useCallback((onError: (message: string) => void): TextAnchor | null => {
    if (!activeDocument || !pendingSelection) return null;
    const anchor = createAnchorFromSelection({
      documentId: activeDocument.id,
      documentText: activeDocument.text,
      selectedText: pendingSelection.selectedText,
      startOffset: pendingSelection.startOffset,
      endOffset: pendingSelection.endOffset,
    });
    if (!anchor) return null;
    if (exceedsRowBudget(anchor.quote)) {
      onError(ROW_SIZE_ERROR);
      return null;
    }
    onError('');
    commit((current) => activateWorkspaceAnchor(current, anchor));
    dismissSelectionToolbar();
    return anchor;
  }, [activeDocument, commit, dismissSelectionToolbar, pendingSelection]);

  const setActiveAnchorId = useCallback((anchorId: string): boolean => {
    let validAnchor = false;
    const saved = commit((current) => {
      const anchor = current.anchorStorage.anchorsById[anchorId];
      if (!activeDocument || !anchor || anchor.documentId !== activeDocument.id) return current;
      validAnchor = true;
      return setWorkspaceActiveAnchor(current, activeDocument.id, anchorId);
    });
    if (!validAnchor || !saved) return false;
    setPending(null);
    return true;
  }, [activeDocument, commit]);

  const clearActiveAnchor = useCallback(() => {
    if (activeDocument) {
      commit((current) => setWorkspaceActiveAnchor(current, activeDocument.id, null));
    }
    setPending(null);
  }, [activeDocument, commit]);

  const activateAnchor = useCallback((anchor: TextAnchor) => {
    commit((current) => activateWorkspaceAnchor(current, anchor));
    setPending(null);
  }, [commit]);

  return {
    anchorStorage,
    activeAnchor,
    activeAnchorId,
    anchors,
    selectionToolbarPlacement: currentSelection?.placement ?? null,
    showSelectionActions,
    dismissSelectionToolbar,
    resetSelectionState: dismissSelectionToolbar,
    confirmPendingSelection,
    setActiveAnchorId,
    clearActiveAnchor,
    activateAnchor,
  };
}
