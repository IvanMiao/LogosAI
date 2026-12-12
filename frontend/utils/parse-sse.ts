import type { AiPayloads } from '@logosai/shared/ai-events';

export { consumeSseBuffer, parseSseBlock, type ParsedSseEvent } from '@logosai/shared/sse';
export type StreamStagePayload = AiPayloads['stage'];
export type StreamChunkPayload = AiPayloads['chunk'];
export type StreamDonePayload = AiPayloads['done'];
export type StreamErrorPayload = AiPayloads['error'];
