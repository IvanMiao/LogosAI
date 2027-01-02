import { useCallback, useRef, useState } from 'react';
import type { LocalWorkspaceState } from '@/features/reading/reading-cloud-state';
import {
  readLocalWorkspace,
  writeLocalWorkspace,
} from '@/features/reading/reading-workspace-storage';

const SAVE_ERROR = 'This change could not be saved. Check browser storage and try again.';

export interface ReadingWorkspaceStore {
  state: LocalWorkspaceState;
  error: string;
  commit: (change: (state: LocalWorkspaceState) => LocalWorkspaceState) => boolean;
  replace: (state: LocalWorkspaceState) => void;
}

export function useReadingWorkspace(userId: string): ReadingWorkspaceStore {
  const [state, setState] = useState(() => readLocalWorkspace(userId));
  const [error, setError] = useState('');
  const stateRef = useRef(state);
  const persisted = useRef(state);

  const apply = useCallback((next: LocalWorkspaceState, requireStorage: boolean) => {
    const saved = writeLocalWorkspace(persisted.current, next, userId);
    setError(saved ? '' : SAVE_ERROR);
    if (!saved && requireStorage) return false;
    if (saved) persisted.current = next;
    stateRef.current = next;
    setState(next);
    return true;
  }, [userId]);

  const commit = useCallback((
    change: (current: LocalWorkspaceState) => LocalWorkspaceState,
  ): boolean => {
    const current = stateRef.current;
    const next = change(current);
    // Keep notes and streaming output available for cloud sync even if local storage fills up.
    // Library changes must succeed locally before we navigate or discard an import draft.
    return apply(next, next.documentLibrary !== current.documentLibrary);
  }, [apply]);

  const replace = useCallback((next: LocalWorkspaceState): void => {
    apply(next, false);
  }, [apply]);

  return { state, error, commit, replace };
}
