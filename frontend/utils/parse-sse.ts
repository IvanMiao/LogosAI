import type { AiPayloads } from '../../packages/shared/src/ai-events';

export { consumeSseBuffer, parseSseBlock, type ParsedSseEvent } from '../../packages/shared/src/sse';
export type StreamStagePayload = AiPayloads['stage'];
export type StreamChunkPayload = AiPayloads['chunk'];
export type StreamDonePayload = AiPayloads['done'];
export type StreamErrorPayload = AiPayloads['error'];
