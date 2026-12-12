import * as Sentry from '@sentry/cloudflare';
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { AiEvent, AnchorIdentity } from '@logosai/shared/ai-events';
import { findUserSettings } from '../account/account-repository';
import type { CloudflareApp } from '../env';
import { ApiError } from '../http/api-error';
import { decryptUserSecret } from '../security/secret-encryption';
import { createGeminiClient, GenerationError } from './gemini-client';
import { analyze } from './pipeline';
import { analysisSchema, anchorAnalysis, anchorSchema, type Analysis } from './requests';

type AiContext = Context<CloudflareApp>;

async function userKey(context: AiContext): Promise<string> {
  const { id } = context.get('user');
  const settings = await findUserSettings(context.env.LOGOSAI_DB, id);
  if (!settings?.encryptedApiKey || !settings.apiKeyIv) {
    throw new ApiError(401, 'API_KEY_REQUIRED', 'Add a Gemini API key in Settings before using AI features.');
  }
  return decryptUserSecret(
    { ciphertext: settings.encryptedApiKey, iv: settings.apiKeyIv },
    context.env.CREDENTIALS_ENCRYPTION_KEY, id,
  );
}

function errorMessage(error: unknown): string {
  if (error instanceof GenerationError) return error.message;
  if (error instanceof Error && error.name === 'TimeoutError') return 'Gemini timed out. Try again.';
  return 'Analysis failed. Try again.';
}

async function streamAnalysis(context: AiContext, input: Analysis, identity?: AnchorIdentity) {
  const key = await userKey(context);
  const response = streamSSE(context, async (stream) => {
    const controller = new AbortController();
    stream.onAbort(() => controller.abort());
    const signal = AbortSignal.any([controller.signal, context.req.raw.signal]);
    const emit = async ({ event, ...payload }: AiEvent) => {
      signal.throwIfAborted();
      await stream.writeSSE({ event, data: JSON.stringify({ ...identity, ...payload }) });
    };
    await stream.write(': stream-start\n\n');
    try {
      await Sentry.startSpan({
        name: identity ? 'anchor' : 'analysis', op: 'gen_ai.pipeline',
        attributes: { 'gen_ai.request.model': input.model },
      }, () => analyze(createGeminiClient(key, signal), input, emit));
    } catch (error) {
      if (signal.aborted) return;
      const message = errorMessage(error);
      Sentry.captureException(new Error(message), { tags: { model: input.model } });
      await emit({ event: 'error', message });
    } finally {
      // The SDK can release its reader before the upstream body has ended.
      controller.abort();
    }
  });
  response.headers.set('Cache-Control', 'no-cache, no-transform');
  return response;
}

async function readJson(context: AiContext): Promise<unknown> {
  try {
    return await context.req.json();
  } catch {
    throw new ApiError(422, 'INVALID_JSON', 'Send a valid JSON request.');
  }
}

export async function analyzeDocument(context: AiContext) {
  const parsed = analysisSchema.safeParse(await readJson(context));
  if (!parsed.success) throw new ApiError(422, 'INVALID_ANALYSIS', 'Check the source text and model.');
  return streamAnalysis(context, parsed.data);
}

export async function runAnchor(context: AiContext) {
  const parsed = anchorSchema.safeParse(await readJson(context));
  if (!parsed.success) throw new ApiError(422, 'INVALID_ANCHOR', 'Check the passage, skill and model.');
  return streamAnalysis(context, anchorAnalysis(parsed.data), {
    request_id: 'request-' + crypto.randomUUID().replaceAll('-', ''),
    trace_id: 'trace-' + crypto.randomUUID().replaceAll('-', ''),
    anchor_id: parsed.data.anchor.id,
  });
}
