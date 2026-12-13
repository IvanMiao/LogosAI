import { isCloudWorkspace, isSessionReceipt, isPreferencesResponse } from '@logosai/shared/reading-guards';
import type {
  CloudWorkspaceState,
  ReadingSessionSnapshot,
  WorkspacePreferencesPayload,
} from '@/features/reading';
import type { CloudWorkspacePort } from '@/features/reading/reading-sync';
import { requestCloudEmpty, requestCloudJson } from './cloud-api';

function validated<T>(body: unknown, guard: (value: unknown) => value is T): T {
  if (!guard(body)) throw new Error('Invalid workspace response. Retry cloud sync.');
  return body;
}

export async function getCloudWorkspace(): Promise<CloudWorkspaceState> {
  return validated(await requestCloudJson<unknown>('/api/workspace'), isCloudWorkspace);
}

export async function saveCloudReadingSession(
  snapshot: ReadingSessionSnapshot,
  revision: number,
): Promise<{ revision: number; syncedAt: string }> {
  const body = await requestCloudJson<unknown>(`/api/reading-sessions/${encodeURIComponent(snapshot.document.id)}`, {
    method: 'PUT',
    headers: { 'If-Match': `"${revision}"` },
    body: JSON.stringify(snapshot),
  });
  return validated(body, isSessionReceipt);
}

export function deleteCloudReadingSession(sessionId: string, revision: number): Promise<void> {
  return requestCloudEmpty(
    `/api/reading-sessions/${encodeURIComponent(sessionId)}`,
    { method: 'DELETE', headers: { 'If-Match': `"${revision}"` } },
  );
}

export async function saveCloudWorkspacePreferences(
  preferences: WorkspacePreferencesPayload,
): Promise<{ preferences: WorkspacePreferencesPayload }> {
  const body = await requestCloudJson<unknown>('/api/workspace/preferences', {
    method: 'PUT',
    body: JSON.stringify(preferences),
  });
  return validated(body, isPreferencesResponse);
}

export const httpCloudWorkspace: CloudWorkspacePort = {
  load: getCloudWorkspace,
  saveSession: saveCloudReadingSession,
  deleteSession: deleteCloudReadingSession,
  savePreferences: saveCloudWorkspacePreferences,
};
