import { z } from 'zod';
import { GoogleGenAI, type GenerateContentConfig, type GenerateContentParameters } from '@google/genai/web';
import type { AnalysisModel, detectionModel } from '@logosai/shared/models';

export interface Generation {
  model: AnalysisModel | typeof detectionModel;
  system: string;
  text: string;
  retry?: string;
  config: Pick<GenerateContentConfig,
    'temperature' | 'maxOutputTokens' | 'thinkingConfig' | 'responseMimeType' | 'responseSchema'>;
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

function parameters(input: Generation): GenerateContentParameters {
  const parts = [{ text: input.text }];
  if (input.retry) parts.push({ text: '\n\n' + input.retry });
  return {
    model: input.model,
    contents: [{ role: 'user', parts }],
    config: { ...input.config, systemInstruction: input.system },
  };
}

export function createGeminiClient(apiKey: string, signal: AbortSignal) {
  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      async fetch(url, options) {
        signal.throwIfAborted();
        const response = await fetch(url, {
          ...options,
          signal: AbortSignal.any([signal, AbortSignal.timeout(1_200_000)]),
          redirect: 'manual',
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw requestError(response.status);
        }
        return response;
      },
    },
  });

  return {
    async generate(input: Generation) {
      const { parts } = decode(await ai.models.generateContent(parameters(input)));
      return parts.filter((p) => !p.thought).map((p) => p.text).join('').trim();
    },
    async *stream(input: Generation) {
      const stream = await ai.models.generateContentStream(parameters(input));
      let finished = false;
      for await (const response of stream) {
        const frame = decode(response);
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
