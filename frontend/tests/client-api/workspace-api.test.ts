import { afterEach, expect, it, vi } from 'vitest';
import { getCloudWorkspace, saveCloudReadingSession, saveCloudWorkspacePreferences } from '@/client-api/workspace-api';
import { DEFAULT_READER_PREFERENCES } from '@/features/reading/reading-storage';
import type { CloudWorkspaceState } from '@logosai/shared/reading';

const now = '2026-10-10T00:00:00Z';
const workspace: CloudWorkspaceState = {
  preferences: { readerPreferences: DEFAULT_READER_PREFERENCES, activeDocumentId: null, analysisLanguage: 'en' },
  sessions: [{
    document: { id: 'a', title: 'Book', text: 'Text', sourceType: 'paste', createdAt: now, updatedAt: now },
    activeAnchorId: null, anchors: [], artifacts: [], syncedAt: now, revision: 1,
  }],
};

afterEach(() => vi.unstubAllGlobals());

it('accepts a complete workspace and rejects inconsistent cloud data before hydration', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json(workspace))
    .mockResolvedValueOnce(Response.json({ ...workspace, sessions: [{ ...workspace.sessions[0], activeAnchorId: 'missing' }] }))
    .mockResolvedValueOnce(Response.json({ ...workspace, sessions: [...workspace.sessions, ...workspace.sessions] }));
  vi.stubGlobal('fetch', request);
  expect(await getCloudWorkspace()).toEqual(workspace);
  await expect(getCloudWorkspace()).rejects.toThrow('Invalid workspace');
  await expect(getCloudWorkspace()).rejects.toThrow('Invalid workspace');
});

it('does not acknowledge malformed writes', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ revision: -1, syncedAt: now }));
  await expect(saveCloudReadingSession(workspace.sessions[0], 1)).rejects.toThrow('Invalid workspace');
  await expect(saveCloudWorkspacePreferences(workspace.preferences)).rejects.toThrow('Invalid workspace');
});
