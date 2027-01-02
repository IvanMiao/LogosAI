import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { documentIdFromPath, readingPath } from './reading-navigation';
import type { WorkspaceController } from './workspace-types';

interface RouteSyncState {
  pathname: string;
  pending: boolean;
  activeId: string | null;
  known: boolean;
}

interface RouteSyncInput {
  workspace: WorkspaceController;
  navigate: ReturnType<typeof useNavigate>;
  pathname: string;
  isReadingRoute: boolean;
  targetId: string | null;
  activeId: string | null;
  known: boolean;
  loading: boolean;
}

export function useWorkspaceNavigation(workspace: WorkspaceController, cloudEnabled: boolean) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeId = workspace.activeDocument?.id ?? null;
  const isReadingRoute = location.pathname.startsWith('/app/readings/');
  const targetId = documentIdFromPath(location.pathname);
  const loading = cloudEnabled && workspace.viewModel.cloudSyncTone === 'loading';
  const known = workspace.documents.some(({ id }) => id === targetId);
  const sync = useRef<RouteSyncState>({ pathname: '', pending: true, activeId, known: false });

  useEffect(() => {
    reconcileWorkspaceRoute(sync.current, {
      workspace,
      navigate,
      pathname: location.pathname,
      isReadingRoute,
      targetId,
      activeId,
      known,
      loading,
    });
  }, [activeId, isReadingRoute, known, loading, location.pathname, navigate, targetId, workspace]);

  return {
    loading: loading || Boolean(targetId && known && targetId !== activeId),
    unavailable: isReadingRoute && !known && !loading,
    openDocument: (id: string) => navigate(readingPath(id)),
    startNewDocument: () => navigate('/app/new'),
  };
}

function reconcileWorkspaceRoute(state: RouteSyncState, input: RouteSyncInput): void {
  if (input.loading) {
    state.pending = true;
    return;
  }
  if (followDeletedReading(state, input)) return;
  if (routeChanged(state, input)) {
    state.known = input.known;
    state.pathname = input.pathname;
    state.pending = true;
  }
  if (state.pending) {
    if (!applyRequestedDocument(input.workspace, input.targetId, input.known, input.pathname)) {
      return;
    }
    state.pending = false;
    state.activeId = input.activeId;
    if (!input.isReadingRoute && input.activeId) {
      input.navigate(readingPath(input.activeId), { replace: true });
    }
    return;
  }
  if (state.activeId !== input.activeId) {
    state.activeId = input.activeId;
    input.navigate(input.activeId ? readingPath(input.activeId) : '/app/new');
  }
}

function applyRequestedDocument(
  workspace: WorkspaceController, targetId: string | null, known: boolean, pathname: string,
): boolean {
  const activeId = workspace.activeDocument?.id;
  if (targetId && known && activeId !== targetId) {
    workspace.openDocument(targetId);
    return false;
  }
  if (pathname === '/app/new' && activeId) {
    workspace.startNewDocument();
    return false;
  }
  return true;
}

function routeChanged(state: RouteSyncState, input: RouteSyncInput): boolean {
  return state.pathname !== input.pathname || state.known !== input.known;
}

function followDeletedReading(state: RouteSyncState, input: RouteSyncInput): boolean {
  if (state.pathname !== input.pathname || !state.known || input.known
    || state.activeId !== input.targetId || state.activeId === input.activeId) return false;
  state.known = false;
  state.activeId = input.activeId;
  input.navigate(input.activeId ? readingPath(input.activeId) : '/app/new', { replace: true });
  return true;
}
