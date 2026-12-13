import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getPlatformProxy } from 'wrangler';

const origin = 'https://logosai.ymiao.dev';
const ready = new URL('/api/ready', origin);

export async function inspect(url, response, release) {
  const { status, headers } = response;
  if (status === 403 && url.hostname === 'logosai.ymiao.dev'
      && headers.get('cf-mitigated')?.toLowerCase() === 'challenge') {
    if (url.pathname === '/api/ready') throw new Error('Readiness blocked by Cloudflare challenge');
    return 'unverified';
  }
  if (status !== 200) throw new Error(`HTTP ${status}`);

  const type = headers.get('content-type')?.split(';')[0];
  if (url.pathname === '/') {
    const html = await response.text();
    if (type !== 'text/html' || !html.includes('id="root"')) {
      throw new Error('Missing application HTML');
    }
    if (release && !html.includes(`name="release" content="${release}"`)) throw new Error('Stale HTML');
  } else {
    const body = type === 'application/json' && await response.json();
    if (body?.status !== 'ok') throw new Error('Invalid health response');
    if (url.pathname === '/api/ready' && (!release || body.release !== release)) {
      throw new Error('Unexpected Worker release');
    }
  }
  return 'healthy';
}

async function publicProbe(url) {
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
  return inspect(url, response, process.env.GITHUB_SHA);
}

// Keep the mandatory probe independent of browser challenges on the public hostname.
export async function verifyReadiness({ PROBE_TOKEN, GITHUB_SHA }, connect = getPlatformProxy) {
  if (!PROBE_TOKEN || !GITHUB_SHA) throw new Error('Missing probe token or release SHA');
  const proxy = await connect({
    configPath: fileURLToPath(new URL('./readiness.json', import.meta.url)),
    envFiles: [],
    persist: false,
  });
  try {
    const response = await proxy.env.PRODUCTION.fetch(ready.href, {
      headers: { Authorization: `Bearer ${PROBE_TOKEN}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(30000),
    });
    return await inspect(ready, response, GITHUB_SHA);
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
    console.error(`::error::${address} failed (${error instanceof SyntaxError ? "invalid JSON" : error.message})`);
    process.exitCode = 1;
  }
  const line = `- ${address} — ${result}\n`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const publicUrls = [new URL('/', origin), new URL('/api/health', origin)];
  await Promise.all([
    ...publicUrls.map(url => check(url.href, () => publicProbe(url))),
    check('Worker service binding /api/ready', () => verifyReadiness(process.env)),
  ]);
}
