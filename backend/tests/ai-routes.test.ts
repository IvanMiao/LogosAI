import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeSseBuffer } from '@logosai/shared/sse';
import { createApp } from '../src/app';
import { findUserSettings } from '../src/account/account-repository';
import type { CloudflareBindings } from '../src/env';
import { encryptUserSecret } from '../src/security/secret-encryption';

const session = vi.hoisted(() => vi.fn());
vi.mock('../src/auth/auth', () => ({ createAuth: () => ({ api: { getSession: session } }) }));
vi.mock('../src/account/account-repository', () => ({ findUserSettings: vi.fn() }));

const apiKey = 'test-secret-value';
const env = { CREDENTIALS_ENCRYPTION_KEY: btoa('a'.repeat(32)) } as CloudflareBindings;
const provider = vi.fn<typeof fetch>();
const anchor = {
  document: { id: 'doc', text: 'Alpha beta gamma.' },
  anchor: { id: 'selection', quote: 'beta', start_offset: 6, end_offset: 10 },
  skill: 'explain',
};
const analysis = { text: 'Source' };
const app = createApp();

beforeEach(async () => {
  session.mockResolvedValue({ user: { id: 'reader' } });
  const { ciphertext, iv } = await encryptUserSecret(apiKey, env.CREDENTIALS_ENCRYPTION_KEY, 'reader');
  vi.mocked(findUserSettings).mockResolvedValue({
    userId: 'reader', model: 'gemini-2.5-flash', provider: 'gemini',
    encryptedApiKey: ciphertext, apiKeyIv: iv, apiKeyHint: 'alue',
    encryptionKeyVersion: 1, updatedAt: 0,
  });
  vi.stubGlobal('fetch', provider);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function request(body: object, path = 'anchor' in body ? '/api/anchors/run' : '/api/analyze/stream') {
  return app.request(path, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Cookie: 'private', Authorization: 'private' },
  }, env);
}

async function events(body: object) {
  const response = await request(body);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  const output: Array<{ event: string; data: Record<string, string> }> = [];
  const rest = consumeSseBuffer(await response.text(), ({ event, data }) => {
    output.push({ event, data: JSON.parse(data) });
  });
  expect(rest).toBe('');
  return output;
}

function result(text: string) {
  return Response.json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });
}

function detect(correction_needed = false) {
  provider.mockResolvedValueOnce(result(JSON.stringify({ language: 'FR', genre: 'General', correction_needed })));
}

function frame(text: string, finishReason?: string, thought = false) {
  const candidate = { content: { parts: [{ text, thought }] }, finishReason };
  return 'data: ' + JSON.stringify({ candidates: [candidate] }) + '\r\n\r\n';
}

function stream(...frames: string[]) {
  const bytes = new TextEncoder().encode(frames.join(''));
  provider.mockResolvedValueOnce(new Response(new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3));
      controller.close();
    },
  })));
}

function payload(index: number) {
  return JSON.parse(String(provider.mock.calls[index][1]?.body));
}

describe('Worker AI boundary', () => {
  it.each([analysis, anchor])('requires login and a saved user key %#', async (body) => {
    session.mockResolvedValueOnce(null);
    expect((await request(body)).status).toBe(401);
    expect(findUserSettings).not.toHaveBeenCalled();
    vi.mocked(findUserSettings).mockResolvedValueOnce(null);
    expect(await (await request(body)).json()).toMatchObject({ code: 'API_KEY_REQUIRED' });
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([{ ...analysis, model: '../other' }, { ...anchor, skill: 'unknown' },
    { ...anchor, anchor: { ...anchor.anchor, end_offset: 0 } }, { text: 10 }])(
    'rejects invalid input %# before generation', async (body) => {
      expect((await request(body)).status).toBe(422);
      expect(provider).not.toHaveBeenCalled();
    },
  );

  it('only accepts POST on the two known paths', async () => {
    expect((await app.request('/api/anchors/run')).status).toBe(404);
    expect((await request(anchor, '/api/anchors/explain')).status).toBe(404);
  });

  it.each([['explain', 'Explain'], ['translate', 'Translate'], ['vocab', 'Extract']])(
    'streams %s with stable IDs and isolated thought summaries', async (skill, instruction) => {
      detect();
      stream(frame('thought', undefined, true), frame('中文'), frame('é', 'STOP'));
      const output = await events({ ...anchor, skill });
      expect(output.map((e) => e.event)).toEqual(['stage', 'stage', 'thinking', 'chunk', 'chunk', 'done']);
      for (const { data } of output) {
        expect(data.anchor_id).toBe('selection');
        expect(data.request_id).toMatch(/^request-/);
        expect(data.request_id).toBe(output[0].data.request_id);
        expect(data.trace_id).toMatch(/^trace-/);
        expect(data.trace_id).toBe(output[0].data.trace_id);
      }
      expect(output.at(-1)?.data.result).toBe('中文é');
      expect(payload(1).contents[0].parts[0].text).toContain(instruction);
      expect(payload(1).contents[0].parts[0].text).toContain('Selected passage:\nbeta');
      expect(payload(1).generationConfig).toEqual({ temperature: 0.3, thinkingConfig: { includeThoughts: true } });
      for (const [url, options] of provider.mock.calls) {
        expect(String(url)).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\//);
        expect(String(url)).not.toContain(apiKey);
        const headers = new Headers(options?.headers);
        expect(headers.get('content-type')).toBe('application/json');
        expect(headers.get('x-goog-api-key')).toBe(apiKey);
        expect(headers.has('cookie')).toBe(false);
        expect(headers.has('authorization')).toBe(false);
        expect(options?.redirect).toBe('manual');
      }
    },
  );

  it.each([['gemini-4-carbon', 32768], ['gemini-4-hydrogen', 65536], ['gemini-4-neon', 65536]])(
    'uses provider sampling defaults and the output limit for %s', async (model, maxOutputTokens) => {
      detect(true);
      provider.mockResolvedValueOnce(result('fixed'));
      stream(frame('answer', 'STOP'));
      const output = await events({ ...analysis, model });
      expect(output.slice(0, 3).map((e) => e.data.stage)).toEqual(['detect', 'correct', 'interpret']);
      expect(provider.mock.calls[2][0]).toContain(model + ':streamGenerateContent?alt=sse');
      expect(payload(2).generationConfig).toEqual({ maxOutputTokens, thinkingConfig: { includeThoughts: true } });
      expect(payload(2).contents[0].parts).toEqual([{ text: 'fixed' }]);
    },
  );

  it('skips correction, numbers paragraphs, retries once and normalizes tags', async () => {
    detect(true);
    stream(frame('[[OVERVIEW]]\n[[P1]]\n[[SYNTHESIS]]', 'STOP'));
    stream(frame('[[OVERVIEW]] Intro\n**[[P1]]**\nOne\n[[P2] Two\n[[SYNTHESIS]]', 'STOP'));
    const output = await events({ ...analysis, paragraphs: ['A', 'B'], user_language: 'zh' });
    expect(output.filter((e) => e.event === 'stage').map((e) => e.data.stage))
      .toEqual(['detect', 'interpret', 'retry']);
    expect(payload(1).systemInstruction.parts[0].text).toContain('Chinese');
    expect(payload(1).contents[0].parts[0].text).toBe('[[P1]]\nA\n\n[[P2]]\nB');
    expect(payload(2).contents[0].parts[1].text).toContain('missing P2');
    expect(output.at(-1)?.data.result).toBe('[[OVERVIEW]]\nIntro\n[[P1]]\nOne\n[[P2]]\nTwo\n[[SYNTHESIS]]');
  });

  it('returns the second attempt even if its tags are imperfect', async () => {
    detect();
    stream(frame('first', 'STOP'));
    stream(frame('second', 'STOP'));
    expect((await events({ ...analysis, paragraphs: ['A'] })).at(-1)?.data.result).toBe('second');
    expect(provider).toHaveBeenCalledTimes(3);
  });

  it('falls back once for an empty completed stream', async () => {
    detect();
    stream(frame('', 'STOP'));
    provider.mockResolvedValueOnce(result('fallback'));
    expect((await events(analysis)).at(-1)?.data.result).toBe('fallback');
  });

  it.each([frame('partial'), frame('partial', 'MAX_TOKENS'), 'data: broken\n\n'])(
    'fails closed on incomplete or invalid upstream data %#', async (data) => {
      detect();
      stream(data);
      const output = await events(anchor);
      expect(output.at(-1)).toMatchObject({ event: 'error', data: { anchor_id: 'selection' } });
      expect(output.map((e) => e.event)).not.toContain('done');
      expect(provider).toHaveBeenCalledTimes(2);
    },
  );

  it('never retries a redirect or forwards a key to another provider', async () => {
    provider.mockResolvedValueOnce(Response.redirect('https://untrusted.invalid'));
    expect((await events(analysis)).at(-1)?.event).toBe('error');
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('aborts an open provider stream when generation stops early', async () => {
    detect();
    provider.mockResolvedValueOnce(new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(frame('partial', 'MAX_TOKENS')));
      },
    })));
    expect((await events(analysis)).at(-1)?.data.message).toMatch(/output limit/);
    expect(provider.mock.calls[1][1]?.signal?.aborted).toBe(true);
  });

  it('rejects blocked prompts before starting interpretation', async () => {
    provider.mockResolvedValueOnce(Response.json({ promptFeedback: { blockReason: 'SAFETY' } }));
    expect((await events(analysis)).at(-1)).toMatchObject({
      event: 'error', data: { message: 'Gemini could not process this request.' },
    });
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('fails when the non-streaming fallback is empty too', async () => {
    detect();
    stream(frame('', 'STOP'));
    provider.mockResolvedValueOnce(result(''));
    expect((await events(analysis)).at(-1)?.event).toBe('error');
    expect(provider).toHaveBeenCalledTimes(3);
  });

  it('does not echo Gemini errors or credentials', async () => {
    provider.mockResolvedValueOnce(new Response(apiKey, { status: 429 }));
    const output = await events(anchor);
    expect(output.at(-1)?.data.message).toMatch(/quota/);
    expect(JSON.stringify(output)).not.toContain(apiKey);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('cancels the upstream fetch when the reader stops', async () => {
    let signal: AbortSignal | undefined;
    provider.mockImplementationOnce((_, options) => new Promise((_, reject) => {
      signal = options?.signal ?? undefined;
      signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const reader = (await request(analysis)).body!.getReader();
    await reader.read();
    await reader.read();
    await vi.waitFor(() => expect(signal).toBeDefined());
    await reader.cancel();
    expect(signal?.aborted).toBe(true);
  });
});

it('prepares PDF fragments during detection and validates the exact supplied tags', async () => {
  const paragraphs = ['Freedom is', '27', 'not ease.', 'Why?'];
  provider.mockResolvedValueOnce(result(JSON.stringify({
    language: 'EN', genre: 'General', correction_needed: true, joinAfter: [1], dehyphenateAfter: [], discard: [2],
  })));
  const reading = '[[OVERVIEW]]\nIntro\n[[P1,P3]]\nOne\n[[P4]]\nTwo\n[[SYNTHESIS]]\nEnd';
  stream(frame(reading, 'STOP'));
  const output = await events({ text: paragraphs.join('\n\n'), paragraphs, pdfPages: '26-28' });
  expect(payload(0).contents[0].parts[0].text).toContain('[[P2]]\n27');
  expect(payload(1).contents[0].parts[0].text).toBe('[[P1,P3]]\nFreedom is not ease.\n\n[[P4]]\nWhy?');
  expect(output.at(-1)?.data.result).toBe(reading);
  expect(provider).toHaveBeenCalledTimes(2);
});

it('rejects a PDF retry with missing paragraphs', async () => {
  detect();
  stream(frame('first', 'STOP'));
  stream(frame('second', 'STOP'));
  const output = await events({ text: 'One', paragraphs: ['One'], pdfPages: '26-28' });
  expect(output.at(-1)?.event).toBe('error');
});

it('repairs only empty or wrong-language PDF blocks and keeps accepted commentary', async () => {
  detect();
  stream(frame('[[OVERVIEW]]\n概述\n[[P1]]\n原讲解\n[[P2]]\n[[P3]]\nFrench only\n[[SYNTHESIS]]\n结语', 'STOP'));
  stream(frame('[[P1]]\n改动\n[[P2]]\n第二\n[[P3]]\n第三', 'STOP'));
  const output = await events({
    text: 'A B C', paragraphs: ['A', 'B', 'C'], pdfPages: '1', user_language: 'zh', model: 'gemini-4-neon',
  });
  expect(provider.mock.calls[0][0]).toContain('gemini-4-hydrogen:generateContent');
  expect(provider.mock.calls[2][0]).toContain('gemini-4-neon:streamGenerateContent');
  const retry = payload(2).contents[0].parts[1].text;
  expect(retry).toContain('[[P2]] [[P3]]');
  expect(retry).not.toContain('[[P1]]');
  expect(retry).toContain('Chinese');
  expect(output.at(-1)?.data.result).toContain('原讲解\n\n[[P2]]\n第二\n\n[[P3]]\n第三');
});

it('routes stale Argon requests directly to Carbon', async () => {
  detect();
  stream(frame('answer', 'STOP'));
  await events({ ...analysis, model: 'gemini-4-argon' });
  expect(provider.mock.calls[1][0]).toContain('gemini-4-carbon:streamGenerateContent?alt=sse');
});

it.each([
  ['gemini-4-neon', 'gemini-4-hydrogen'],
  ['gemini-4-hydrogen', 'gemini-4-hydrogen'],
  ['gemini-4-carbon', 'gemini-2.5-flash-lite'],
  ['gemini-2.5-flash', 'gemini-2.5-flash-lite'],
  ['gemini-2.5-pro', 'gemini-2.5-flash-lite'],
])('routes text and PDF detection separately from %s commentary', async (model, detector) => {
  for (const pdfPages of [undefined, '1']) {
    provider.mockClear();
    detect();
    stream(frame('[[OVERVIEW]]\nIntro\n[[P1]]\nBody\n[[SYNTHESIS]]\nEnd', 'STOP'));
    const output = await events({ text: 'Source', model, paragraphs: ['Source'], pdfPages });
    expect(output.at(-1)?.event).toBe('done');
    expect(provider.mock.calls[0][0]).toContain(detector + ':generateContent');
    expect(provider.mock.calls[1][0]).toContain(model + ':streamGenerateContent');
  }
});
