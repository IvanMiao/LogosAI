import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import { productionOrigin } from './production-config.mjs';

class ProbeError extends Error {}

export async function inspect(url, response, release, origin) {
  const { status, headers } = response;
  if (status === 403 && url.origin === origin
      && headers.get('cf-mitigated')?.toLowerCase() === 'challenge') {
    if (url.pathname === '/api/ready') throw new ProbeError('Readiness blocked by Cloudflare challenge');
    return 'unverified';
  }
  if (status !== 200) throw new ProbeError(`HTTP ${status}`);

  const type = headers.get('content-type')?.split(';')[0];
  if (url.pathname === '/') {
    const html = await response.text();
    if (type !== 'text/html' || !html.includes('id="root"')) {
      throw new ProbeError('Missing application HTML');
    }
    if (release && !html.includes(`name="release" content="${release}"`)) throw new ProbeError('Stale HTML');
  } else {
    const body = type === 'application/json' && await response.json();
    if (body?.status !== 'ok') throw new ProbeError('Invalid health response');
    if (url.pathname === '/api/ready' && (!release || body.release !== release)) {
      throw new ProbeError('Unexpected Worker release');
    }
  }
  return 'healthy';
}

async function publicProbe(url, origin) {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
  return inspect(url, response, process.env.GITHUB_SHA, origin);
}

// Keep the mandatory probe independent of browser challenges on the public hostname.
export async function verifyReadiness({ PROBE_TOKEN, GITHUB_SHA, PRODUCTION_ORIGIN }, connect = getPlatformProxy) {
  if (!PROBE_TOKEN || !GITHUB_SHA) throw new ProbeError('Missing probe token or release SHA');
  const origin = productionOrigin(PRODUCTION_ORIGIN);
  const ready = new URL('/api/ready', origin);
  const proxy = await connect({
    configPath: fileURLToPath(new URL('../../backend/readiness.production.json', import.meta.url)),
    envFiles: [],
    persist: false,
  });
  try {
    const response = await proxy.env.PRODUCTION.fetch(ready.href, {
      headers: { Authorization: `Bearer ${PROBE_TOKEN}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(30000),
    });
    return await inspect(ready, response, GITHUB_SHA, origin);
  } finally {
    await proxy.dispose();
  }
}

async function retry(probe) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await probe();
    } catch (error) {
      if (attempt === 3) throw error;
      await sleep(2000 * attempt);
    }
  }
}

async function check(address, probe) {
  let result;
  try {
    result = await retry(probe);
    if (result === 'unverified') {
      console.warn(`::warning::Cloudflare challenge at ${address}. Verify externally.`);
    }
  } catch (error) {
    result = 'failed';
    console.error(`::error::${address} failed (${error instanceof ProbeError ? error.message : 'probe error'})`);
    process.exitCode = 1;
  }
  const line = `- ${address} — ${result}\n`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origin = productionOrigin(process.env.PRODUCTION_ORIGIN);
  await Promise.all([
    check('Homepage', () => publicProbe(new URL('/', origin), origin)),
    check('Public health', () => publicProbe(new URL('/api/health', origin), origin)),
    check('Worker service binding /api/ready', () => verifyReadiness(process.env)),
  ]);
}
