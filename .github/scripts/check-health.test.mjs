import assert from 'node:assert/strict';
import test from 'node:test';
import { inspect } from './check-health.mjs';

const site = new URL('https://logosai.ymiao.dev/');
const worker = new URL('/api/health', site);
const other = new URL('https://other.invalid/health');

test('only marked Cloudflare 403 responses can be unverified', async () => {
  const headers = { 'CF-Mitigated': 'challenge' };
  const challenge = new Response(null, { status: 403, headers });
  assert.equal(await inspect(worker, challenge), 'unverified');
  await assert.rejects(inspect(other, challenge), /403/);
  await assert.rejects(inspect(site, new Response(null, { status: 403 })), /403/);
  for (const status of [302, 404, 500, 502, 503]) {
    await assert.rejects(inspect(worker, new Response(null, { status, headers })), /HTTP/);
  }
});

test('requires a healthy JSON response or the application shell', async () => {
  const html = body => new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  assert.equal(await inspect(site, html('<div id="root"></div>')), 'healthy');
  await assert.rejects(inspect(site, html('Access denied')));
  for (const target of [worker, other]) {
    assert.equal(await inspect(target, Response.json({ status: 'ok' })), 'healthy');
    await assert.rejects(inspect(target, Response.json({ status: 'error' })));
    await assert.rejects(inspect(target, html('Not found')));
  }
});

test('readiness must verify the requested release even when public probes are challenged', async () => {
  const ready = new URL('/api/ready', site);
  const challenge = new Response(null, { status: 403, headers: { 'cf-mitigated': 'challenge' } });
  await assert.rejects(inspect(ready, challenge, 'new'), /challenge/);
  const ok = () => Response.json({ status: 'ok', release: 'new' });
  await assert.rejects(inspect(ready, ok(), 'old'), /release/);
  assert.equal(await inspect(ready, ok(), 'new'), 'healthy');
  const html = new Response('<div id="root"></div>', { headers: { 'Content-Type': 'text/html' } });
  await assert.rejects(inspect(site, html, 'new'), /Stale HTML/);
});
