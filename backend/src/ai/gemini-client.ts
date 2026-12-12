import { z } from 'zod';
import { consumeSseBuffer } from '@logosai/shared/sse';
import type { AnalysisModel, detectionModel } from '@logosai/shared/models';

export interface Generation {
  model: AnalysisModel | typeof detectionModel;
  system: string;
  text: string;
  retry?: string;
  config: Record<string, unknown>;
}

const partSchema = z.object({ text: z.string().optional(), thought: z.boolean().optional() });
const envelope = z.object({
  candidates: z.array(z.object({
    content: z.object({ parts: z.array(partSchema).optional() }).optional(),
    finishReason: z.string().optional(),
  })).optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  error: z.unknown().optional(),
});

export class GenerationError extends Error {}

function decode(value: unknown) {
  const response = envelope.parse(value);
  const candidate = response.candidates?.[0];
  if (response.error || response.promptFeedback?.blockReason) {
    throw new GenerationError('Gemini could not process this request.');
  }
  return { parts: candidate?.content?.parts ?? [], finished: isFinished(candidate?.finishReason) };
}

function isFinished(reason?: string): boolean {
  if (!reason) return false;
  if (reason === 'STOP') return true;
  throw new GenerationError(reason === 'MAX_TOKENS'
    ? 'Gemini reached the output limit. Try a shorter passage.'
    : 'Gemini stopped before completing the response.');
}

function requestError(status: number): GenerationError {
  if (status === 429) return new GenerationError('Gemini quota exceeded. Try again later.');
  if (status === 404) return new GenerationError('Gemini model unavailable. Check your model in Settings.');
  if ([400, 401, 403].includes(status)) {
    return new GenerationError('Gemini rejected the request. Check your API key and model access.');
  }
  return new GenerationError('Gemini is unavailable. Try again later.');
}

async function* readFrames(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done }).replaceAll('\r', '');
      const frames: string[] = [];
      buffer = consumeSseBuffer(buffer, (frame) => frames.push(frame.data));
      for (const data of frames) yield decode(JSON.parse(data));
      if (done) break;
    }
    if (buffer.trim()) throw new GenerationError('Incomplete Gemini response. Try again.');
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function createGeminiClient(apiKey: string, signal: AbortSignal) {
  async function send(input: Generation, streaming: boolean) {
    const operation = streaming ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + input.model + ':' + operation;
    const parts = [{ text: input.text }];
    if (input.retry) parts.push({ text: '\n\n' + input.retry });
    signal.throwIfAborted();
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.any([signal, AbortSignal.timeout(1_200_000)]),
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: input.system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: input.config,
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw requestError(response.status);
    }
    return response;
  }

  return {
    async generate(input: Generation) {
      const response = await send(input, false);
      const { parts } = decode(await response.json());
      return parts.filter((p) => !p.thought).map((p) => p.text).join('').trim();
    },
    async *stream(input: Generation) {
      const { body } = await send(input, true);
      if (!body) throw new GenerationError('Missing Gemini response stream.');
      let finished = false;
      for await (const frame of readFrames(body)) {
        for (const part of frame.parts) {
          if (part.text) yield { event: part.thought ? 'thinking' as const : 'chunk' as const, delta: part.text };
        }
        finished ||= frame.finished;
      }
      if (!finished) throw new GenerationError('Gemini stream ended prematurely. Try again.');
    },
  };
}

export type GeminiClient = ReturnType<typeof createGeminiClient>;
