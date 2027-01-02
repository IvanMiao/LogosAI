import type { AnalysisStreamStage, AnalysisModel } from '@/types';
import type { AnchorSkill, TextAnchor } from '@/features/anchors';
import type { WorkspaceDocument } from '@/features/reading';
import {
  readApiErrorMessage,
  RemoteApiError,
  reportUnexpectedApiError,
} from '@/client-api/api-error';
import { readAiStream } from './ai-stream';

export interface AnchorStreamMetadata {
  requestId: string;
  traceId: string;
  anchorId: string;
}

export interface RunAnchorExplainRequest {
  model: AnalysisModel;
  document: WorkspaceDocument;
  anchor: TextAnchor;
  skill?: AnchorSkill;
  userLanguage: string;
  signal?: AbortSignal;
}

export interface AnchorExplainCallbacks {
  onThinking?: (delta: string, metadata: AnchorStreamMetadata) => void;
  onRestart?: () => void;
  onChunk: (chunk: string, metadata: AnchorStreamMetadata) => void;
  onStage: (stage: AnalysisStreamStage, metadata: AnchorStreamMetadata) => void;
  onMetadata: (metadata: AnchorStreamMetadata) => void;
}

export interface AnchorExplainResult extends AnchorStreamMetadata {
  result: string;
}

export async function runAnchorSkill(
  request: RunAnchorExplainRequest,
  callbacks: AnchorExplainCallbacks,
): Promise<AnchorExplainResult> {
  try {
    return await requestAnchorSkill(request, callbacks);
  } catch (error) {
    reportUnexpectedApiError(error, 'run_anchor_skill');
    throw error;
  }
}

async function requestAnchorSkill(
  request: RunAnchorExplainRequest,
  callbacks: AnchorExplainCallbacks,
): Promise<AnchorExplainResult> {
  const skill = request.skill ?? 'explain';
  const response = await fetch('/api/anchors/run', {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    },
    signal: request.signal,
    body: JSON.stringify({
      document: {
        id: request.document.id,
        title: request.document.title,
        text: request.document.text,
      },
      anchor: {
        id: request.anchor.id,
        quote: request.anchor.quote,
        start_offset: request.anchor.startOffset,
        end_offset: request.anchor.endOffset,
        scope: request.anchor.scope,
      },
      skill,
      user_language: request.userLanguage,
      model: request.model,
    }),
  });

  if (!response.ok) {
    throw new RemoteApiError(await readApiErrorMessage(response));
  }

  if (!response.body) {
    throw new Error('Streaming is not supported by the browser response');
  }

  return readAnchorStream(response.body, request.anchor.id, callbacks);
}

function requireMetadata(
  payload: Record<string, unknown>,
  expectedAnchorId: string,
  previous: AnchorStreamMetadata | null,
): AnchorStreamMetadata {
  const { request_id: requestId, trace_id: traceId, anchor_id: anchorId } = payload;
  if (typeof requestId !== 'string' || !requestId
    || typeof traceId !== 'string' || !traceId || anchorId !== expectedAnchorId) {
    throw new Error('Invalid anchored stream identity');
  }
  if (previous && (previous.requestId !== requestId || previous.traceId !== traceId)) {
    throw new Error('Anchored stream identity changed before completion');
  }
  return { requestId, traceId, anchorId };
}

async function readAnchorStream(
  body: ReadableStream<Uint8Array>,
  anchorId: string,
  callbacks: AnchorExplainCallbacks,
): Promise<AnchorExplainResult> {
  const state: { metadata: AnchorStreamMetadata | null } = { metadata: null };
  const result = await readAiStream(body, (event, payload) => {
    const metadata = requireMetadata(payload, anchorId, state.metadata);
    if (event.event === 'error') return;
    if (!state.metadata) callbacks.onMetadata(metadata);
    state.metadata = metadata;
    if (event.event === 'stage') {
      if (event.stage === 'retry') callbacks.onRestart?.();
      callbacks.onStage(event.stage, metadata);
    }
    if (event.event === 'thinking') callbacks.onThinking?.(event.delta, metadata);
    if (event.event === 'chunk') callbacks.onChunk(event.delta, metadata);
  });
  if (!state.metadata) throw new Error('Invalid anchored stream identity');
  return { ...state.metadata, result };
}
