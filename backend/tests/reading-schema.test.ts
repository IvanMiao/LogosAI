import { Hono } from 'hono';
import { handleApiError } from '../src/http/error-response';
import type { CloudflareApp } from '../src/env';
import { readingRoutes } from '../src/reading/reading-routes';
import { describe, expect, it } from 'vitest';
import { ReadingSessionSnapshotSchema } from '../src/reading/reading-schema';

const NOW = '2026-08-09T12:00:00.000Z';

function createSnapshot() {
  return {
    document: {
      id: 'document-1',
      title: 'A difficult text',
      text: 'A difficult sentence.',
      sourceType: 'paste',
      createdAt: NOW,
      updatedAt: NOW,
    },
    activeAnchorId: 'anchor-1',
    anchors: [{
      id: 'anchor-1',
      documentId: 'document-1',
      scope: 'selection',
      quote: 'difficult sentence',
      quoteHash: 'hash',
      startOffset: 2,
      endOffset: 20,
      createdAt: NOW,
    }],
    artifacts: [{
      id: 'artifact-1',
      documentId: 'document-1',
      anchorId: 'anchor-1',
      type: 'note',
      title: 'Note',
      content: 'Revisit this image.',
      status: 'draft',
      createdAt: NOW,
      updatedAt: NOW,
    }],
  };
}

describe('reading session validation', () => {
  it('accepts a coherent session aggregate', () => {
    expect(ReadingSessionSnapshotSchema.safeParse(createSnapshot()).success).toBe(true);
  });

  it('rejects an artifact attached to another session', () => {
    const snapshot = createSnapshot();
    snapshot.artifacts[0].documentId = 'document-2';

    expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(false);
  });

  it('rejects duplicate anchor or artifact IDs and validates sourceMeta and provenance', () => {
    const duplicateAnchors = createSnapshot();
    duplicateAnchors.anchors.push({ ...duplicateAnchors.anchors[0] });
    expect(ReadingSessionSnapshotSchema.safeParse(duplicateAnchors).success).toBe(false);

    const validMeta = createSnapshot();
    Object.assign(validMeta.document, { sourceType: 'file', sourceMeta: { kind: 'pdf', pages: '1-3, 8', totalPages: 20 } });
    Object.assign(validMeta.artifacts[0], { provenance: { model: 'gemini-2.5-pro', usage: { inputTokens: 10 } } });
    expect(ReadingSessionSnapshotSchema.safeParse(validMeta).success).toBe(true);

    const invalidMeta = createSnapshot();
    Object.assign(invalidMeta.document, { sourceMeta: { kind: 'pdf', pages: 'invalid' } });
    expect(ReadingSessionSnapshotSchema.safeParse(invalidMeta).success).toBe(false);
  });
});

it('reserves D1 row overhead and measures UTF-8 bytes on text, quote, and content', () => {
  const snapshot = createSnapshot();
  snapshot.document.text = '读'.repeat(660_000);
  expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(true);
  snapshot.document.text += 'a';
  expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(false);
  snapshot.document.text = 'ok';
  snapshot.anchors[0].quote = '字'.repeat(660_001);
  expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(false);
  snapshot.anchors[0].quote = 'ok';
  snapshot.artifacts[0].content = '😀'.repeat(500_000);
  expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(false);
});

it('allows empty quotes only on document-scope anchors', () => {
  const snapshot = createSnapshot();
  snapshot.anchors[0].quote = '';
  expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(false);
  snapshot.anchors[0].scope = 'document';
  expect(ReadingSessionSnapshotSchema.safeParse(snapshot).success).toBe(true);
});

it('returns actionable 413 errors before persistence, including for streamed input', async () => {
  const app = new Hono<CloudflareApp>().route('/', readingRoutes).onError(handleApiError);
  const put = (body: string) => app.request('/document-1', {
    method: 'PUT', headers: { 'If-Match': '"0"' }, body,
  });
  const snapshot = createSnapshot();
  snapshot.document.text = '读'.repeat(700_000);
  const row = await put(JSON.stringify(snapshot));
  expect(row.status).toBe(413);
  expect(await row.json()).toMatchObject({ code: 'READING_ROW_TOO_LARGE' });
  const session = await put('a'.repeat(8_000_001));
  expect(session.status).toBe(413);
  expect(await session.json()).toMatchObject({ code: 'SESSION_TOO_LARGE' });
});
