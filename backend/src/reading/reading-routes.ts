import { bodyLimit } from 'hono/body-limit';
import { MAX_SESSION_BYTES, ROW_SIZE_ERROR, SESSION_SIZE_ERROR } from '@logosai/shared/reading-limits';
import { Hono } from 'hono';
import type { CloudflareApp } from '../env';
import { ApiError } from '../http/api-error';
import {
  deleteReadingSession,
  saveReadingSession,
} from './reading-repository';
import { ReadingSessionSnapshotSchema } from './reading-schema';

function readExpectedRevision(value: string | undefined): number {
  if (!value || !/^"\d+"$/.test(value)) {
    throw new ApiError(428, 'REVISION_REQUIRED', 'Reload LogosAI before saving this reading.');
  }
  const revision = Number(value.slice(1, -1));
  if (!Number.isSafeInteger(revision)) {
    throw new ApiError(422, 'INVALID_REVISION', 'Send a valid reading revision.');
  }
  return revision;
}

export const readingRoutes = new Hono<CloudflareApp>();

const limitSession = bodyLimit({
  maxSize: MAX_SESSION_BYTES,
  onError: context => context.json({ code: 'SESSION_TOO_LARGE', message: SESSION_SIZE_ERROR }, 413),
});

readingRoutes.put('/:sessionId', limitSession, async (context) => {
  const expectedRevision = readExpectedRevision(context.req.header('If-Match'));
  let body: unknown;
  try {
    body = await context.req.json();
  } catch {
    throw new ApiError(422, 'INVALID_JSON', 'Send a valid reading session.');
  }

  const parsed = ReadingSessionSnapshotSchema.safeParse(body);
  if (!parsed.success && parsed.error.issues.some(issue => issue.message === ROW_SIZE_ERROR)) {
    throw new ApiError(413, 'READING_ROW_TOO_LARGE', ROW_SIZE_ERROR);
  }
  if (!parsed.success || parsed.data.document.id !== context.req.param('sessionId')) {
    throw new ApiError(
      422,
      'INVALID_READING_SESSION',
      'The reading session contains invalid or mismatched data.',
    );
  }

  const user = context.get('user');
  const result = await saveReadingSession(
    context.env.LOGOSAI_DB,
    user.id,
    parsed.data,
    expectedRevision,
  );
  return context.json(result);
});

readingRoutes.delete('/:sessionId', async (context) => {
  const user = context.get('user');
  await deleteReadingSession(
    context.env.LOGOSAI_DB,
    user.id,
    context.req.param('sessionId'),
    readExpectedRevision(context.req.header('If-Match')),
  );
  return context.body(null, 204);
});
