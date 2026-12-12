import * as Sentry from '@sentry/cloudflare';
import { z } from 'zod';
import type { AiEvent } from '../../../packages/shared/src/ai-events';
import { detectionModel, models } from '../../../packages/shared/src/models';
import { markerProblem, normalizeMarkers, numberParagraphs, retryInstruction } from './close-reading';
import { GenerationError, type GeminiClient, type Generation } from './gemini-client';
import { CORRECTION_SYS_PROMPT, EXAM_SYS_PROMPT, interpretationPrompt } from './prompts';
import type { Analysis } from './requests';

type Emit = (event: AiEvent) => Promise<void>;
const directives = z.object({ language: z.string(), genre: z.string(), correction_needed: z.boolean() });

async function detect(client: GeminiClient, text: string) {
  const result = await client.generate({
    model: detectionModel, system: EXAM_SYS_PROMPT, text,
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          language: { type: 'STRING' }, genre: { type: 'STRING' }, correction_needed: { type: 'BOOLEAN' },
        },
        required: ['language', 'genre', 'correction_needed'],
      },
    },
  });
  return directives.parse(JSON.parse(result));
}

async function prepare(client: GeminiClient, input: Analysis, emit: Emit): Promise<Generation> {
  const { model, paragraphs, user_language } = input;
  await emit({ event: 'stage', stage: 'detect' });
  const info = await Sentry.startSpan({ name: 'detect', op: 'ai' }, () => detect(client, input.text));
  let text = input.text;
  if (paragraphs?.length) {
    text = numberParagraphs(paragraphs);
  } else if (info.correction_needed) {
    await emit({ event: 'stage', stage: 'correct' });
    const corrected = await Sentry.startSpan({ name: 'correct', op: 'ai' }, () => client.generate({
      model: detectionModel, system: CORRECTION_SYS_PROMPT, text, config: { temperature: 0 },
    }));
    text = corrected || text;
  }
  const { label: _label, ...sampling } = models[model];
  return {
    model, text,
    system: interpretationPrompt(info.language, user_language, Boolean(paragraphs?.length)),
    config: { ...sampling, thinkingConfig: { includeThoughts: true } },
  };
}

async function interpret(client: GeminiClient, request: Generation, emit: Emit) {
  const started = performance.now();
  const chunks: string[] = [];
  for await (const event of client.stream(request)) {
    if (event.event === 'chunk') {
      if (!chunks.length) Sentry.getActiveSpan()?.setAttribute('logosai.time_to_first_token_ms', performance.now() - started);
      chunks.push(event.delta);
    }
    await emit(event);
  }
  const result = chunks.join('').trim();
  if (result) return result;
  const fallback = await client.generate(request);
  if (!fallback) throw new GenerationError('Gemini returned no interpretation. Try again.');
  await emit({ event: 'chunk', delta: fallback });
  return fallback;
}

export async function analyze(client: GeminiClient, input: Analysis, emit: Emit): Promise<void> {
  const request = await prepare(client, input, emit);
  const count = input.paragraphs?.length;
  await emit({ event: 'stage', stage: 'interpret' });
  let result = await Sentry.startSpan({ name: 'interpret', op: 'ai' }, () => interpret(client, request, emit));
  if (count) {
    result = normalizeMarkers(result);
    const problem = markerProblem(result, count);
    if (problem) {
      await emit({ event: 'stage', stage: 'retry' });
      const retry = { ...request, retry: retryInstruction(problem) };
      result = normalizeMarkers(await Sentry.startSpan({ name: 'retry', op: 'ai' },
        () => interpret(client, retry, emit)));
    }
  }
  await emit({ event: 'done', result });
}
