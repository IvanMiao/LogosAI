import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const targets = {
  fly: ['https://logosai.fly.dev/health'],
  worker: ['https://logosai.ymiao.dev/', 'https://logosai.ymiao.dev/api/health'],
};

export async function inspect(url, response) {
  const { status, headers } = response;
  if (status === 403 && url.hostname === 'logosai.ymiao.dev'
      && headers.get('cf-mitigated')?.toLowerCase() === 'challenge') {
    return 'unverified';
  }
  if (status !== 200) throw new Error(`HTTP ${status}`);

  const type = headers.get('content-type')?.split(';')[0];
  if (url.pathname === '/') {
    if (type !== 'text/html' || !(await response.text()).includes('id="root"')) {
      throw new Error('Missing application HTML');
    }
  } else if (type !== 'application/json' || (await response.json())?.status !== 'ok') {
    throw new Error('Invalid health response');
  }
  return 'healthy';
}

async function probe(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
      return await inspect(url, response);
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
  for (const address of targets[process.argv[2]]) await check(address);
}
