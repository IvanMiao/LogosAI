import type { AiEvent } from '@logosai/shared/ai-events';
import { RemoteApiError } from './api-error';
import { readSseStream } from './sse-stream';

type Payload = Record<string, unknown>;

function isPayload(value: unknown): value is Payload {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStage(stage: unknown): AiEvent {
  if (stage === 'detect' || stage === 'correct' || stage === 'interpret' || stage === 'retry') {
    return { event: 'stage', stage };
  }
  throw new Error('Invalid stream stage');
}

function parseEvent(event: string, payload: Payload): AiEvent {
  switch (event) {
    case 'stage':
      return parseStage(payload.stage);
    case 'thinking':
    case 'chunk':
      if (typeof payload.delta !== 'string') throw new Error('Invalid stream delta');
      return { event, delta: payload.delta };
    case 'done':
      if (typeof payload.result !== 'string' || !payload.result.trim()) {
        throw new Error('Stream completed without a result');
      }
      return { event, result: payload.result };
    case 'error':
      return { event, message: typeof payload.message === 'string' ? payload.message : '' };
    default:
      throw new Error('Invalid stream event');
  }
}

export async function readAiStream(
  body: ReadableStream<Uint8Array>,
  receive: (event: AiEvent, payload: Payload) => void,
): Promise<string> {
  let result: string | null = null;
  await readSseStream(body, ({ event, data }) => {
    if (!['stage', 'thinking', 'chunk', 'done', 'error'].includes(event)) return;
    if (result !== null) throw new Error('Stream received an event after completion');
    const payload: unknown = JSON.parse(data);
    if (!isPayload(payload)) throw new Error('Invalid stream payload');
    const parsed = parseEvent(event, payload);
    receive(parsed, payload);
    if (parsed.event === 'error') throw new RemoteApiError(parsed.message || 'Streaming analysis failed');
    if (parsed.event === 'done') result = parsed.result;
  });
  if (result === null) throw new Error('Stream ended unexpectedly before completion');
  return result;
}
