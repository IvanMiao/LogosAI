import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Miniflare, Response as WorkerResponse } from 'miniflare';
import { unstable_splitSqlQuery as splitSql } from 'wrangler';
import { expect, it, vi } from 'vitest';

const site = 'https://reader.example.com';
const fakeKey = 'fake-key-local';

function buildRuntime(directory, outboundService) {
  // Avoid relying on an existing frontend build or a developer's D1 state.
  const assets = join(directory, 'assets');
  mkdirSync(assets);
  const cli = fileURLToPath(new URL('./bin/wrangler.js', import.meta.resolve('wrangler/package.json')));
  execFileSync(process.execPath, [cli, 'deploy',
    '--dry-run', '--assets', assets, '--outdir', directory], {
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  return new Miniflare({
    modules: [{ type: 'ESModule', path: join(directory, 'index.js') }],
    modulesRoot: directory,
    compatibilityDate: '2026-08-08',
    compatibilityFlags: ['nodejs_compat'],
    bindings: {
      BETTER_AUTH_URL: site, TRUSTED_ORIGINS: site,
      BETTER_AUTH_SECRET: crypto.randomUUID(), CREDENTIALS_ENCRYPTION_KEY: btoa('e'.repeat(32)),
    },
    d1Databases: ['LOGOSAI_DB'],
    outboundService,
  });
}

function fakeGemini(request) {
  expect(new URL(request.url).hostname).toBe('generativelanguage.googleapis.com');
  expect(request.headers.get('x-goog-api-key')).toBe(fakeKey);
  expect(request.headers.has('cookie')).toBe(false);
  const streaming = request.url.includes('streamGenerateContent');
  const text = streaming ? 'streamed reply'
    : JSON.stringify({ language: 'EN', genre: 'General', correction_needed: false });
  const result = JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });
  return new WorkerResponse(streaming ? 'data: ' + result + '\n\n' : result, {
    headers: { 'content-type': streaming ? 'text/event-stream' : 'application/json' },
  });
}

async function prepareReader(runtime) {
  const db = await runtime.getD1Database('LOGOSAI_DB');
  for (const name of readdirSync('migrations').filter((name) => name.endsWith('.sql')).sort()) {
    const sql = readFileSync(join('migrations', name), 'utf8');
    for (const statement of splitSql(sql)) await db.prepare(statement).run();
  }
  const headers = { 'Content-Type': 'application/json', Origin: site };
  async function call(path, body, method = 'POST') {
    const response = await runtime.dispatchFetch(site + '/api/' + path, {
      method, headers, body: JSON.stringify(body),
    });
    expect(response.status).toBe(200);
    return response;
  }
  const signup = await call('auth/sign-up/email', {
    email: 'reader@example.com', password: crypto.randomUUID(), name: 'Reader',
  });
  headers.Cookie = signup.headers.get('set-cookie').split(';')[0];
  await call('account/settings', { apiKey: fakeKey, model: 'gemini-4-neon' }, 'PUT');
  return call;
}

it('runs both AI endpoints in workerd with Better Auth, D1 and intercepted Gemini requests', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'logosai-worker-'));
  const provider = vi.fn(fakeGemini);
  let runtime;
  try {
    runtime = buildRuntime(directory, provider);
    const call = await prepareReader(runtime);
    const text = 'A sentence.';
    const analysis = await call('analyze/stream', { text });
    expect(await analysis.text()).toContain('event: done\ndata: {"result":"streamed reply"}');
    const anchor = await call('anchors/run', {
      skill: 'explain', document: { id: 'd', text }, model: 'gemini-4-neon',
      anchor: { id: 'a', quote: 'A', start_offset: 0, end_offset: 1 },
    });
    expect(await anchor.text()).toMatch(/event: done\ndata: .*"anchor_id":"a".*"result":"streamed reply"/);
    expect(provider).toHaveBeenCalledTimes(4);
  } finally {
    await runtime?.dispose();
    rmSync(directory, { recursive: true, force: true });
  }
}, 30_000);
