import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const targets = {
  worker: ['https://logosai.ymiao.dev/', 'https://logosai.ymiao.dev/api/health', 'https://logosai.ymiao.dev/api/ready'],
};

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

async function probe(url) {
  const headers = url.pathname === '/api/ready' ? { Authorization: `Bearer ${process.env.PROBE_TOKEN}` } : {};
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(30000) });
      return await inspect(url, response, process.env.GITHUB_SHA);
    } catch (error) {
      if (attempt === 3) throw error;
      await sleep(2000 * attempt);
    }
  }
}

async function check(address) {
  let result;
  try {
    result = await probe(new URL(address));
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
  await Promise.all(targets[process.argv[2]].map(check));
}
