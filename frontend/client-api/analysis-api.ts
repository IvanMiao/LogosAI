import type { AnalysisStreamStage } from '@/types';
import {
  readApiErrorMessage,
  RemoteApiError,
  reportUnexpectedApiError,
} from '@/client-api/api-error';
import { readAiStream } from './ai-stream';

const STREAM_FLUSH_INTERVAL_MS = 40;

export interface StreamAnalysisRequest {
  model: string;
  text: string;
  userLanguage: string;
  /** Source paragraphs in reading order; requests a paragraph-aligned Close Reading. */
  pdfPages?: string;
  paragraphs?: string[];
  signal?: AbortSignal;
}

export interface StreamAnalysisCallbacks {
  onThinking?: (delta: string) => void;
  onChunk: (chunk: string) => void;
  onStage: (stage: AnalysisStreamStage) => void;
  /** The server discarded its output so far and is generating it again. */
  onRestart?: () => void;
}

export async function streamAnalysis(
  request: StreamAnalysisRequest,
  callbacks: StreamAnalysisCallbacks,
): Promise<string> {
  try {
    return await requestAnalysisStream(request, callbacks);
  } catch (error) {
    reportUnexpectedApiError(error, 'stream_analysis');
    throw error;
  }
}

async function requestAnalysisStream(
  request: StreamAnalysisRequest,
  callbacks: StreamAnalysisCallbacks,
): Promise<string> {
  const response = await fetch('/api/analyze/stream', {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    signal: request.signal,
    body: JSON.stringify({
      text: request.text,
      user_language: request.userLanguage,
      model: request.model,
      pdfPages: request.pdfPages,
      ...(request.paragraphs?.length ? { paragraphs: request.paragraphs } : {}),
    }),
  });

  if (!response.ok) {
    throw new RemoteApiError(await readApiErrorMessage(response));
  }

  if (!response.body) {
    throw new Error('Streaming is not supported by the browser response');
  }

  return readAnalysisStream(response.body, callbacks);
}

async function readAnalysisStream(
  body: ReadableStream<Uint8Array>,
  callbacks: StreamAnalysisCallbacks,
): Promise<string> {
  let pendingChunk = '';
  let lastFlushAt = performance.now();

  const flushPendingChunk = () => {
    if (!pendingChunk) {
      return;
    }

    const nextChunk = pendingChunk;
    pendingChunk = '';
    callbacks.onChunk(nextChunk);
  };

  const result = await readAiStream(body, (event) => {
    if (event.event === 'thinking') callbacks.onThinking?.(event.delta);
    if (event.event === 'stage') {
      if (event.stage === 'retry') {
        pendingChunk = '';
        callbacks.onRestart?.();
      }
      callbacks.onStage(event.stage);
    }
    if (event.event === 'chunk') {
      pendingChunk += event.delta;
      if (performance.now() - lastFlushAt >= STREAM_FLUSH_INTERVAL_MS) {
        flushPendingChunk();
        lastFlushAt = performance.now();
      }
    }
  });
  flushPendingChunk();
  return result;
}
