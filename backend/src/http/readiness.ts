import type { Context } from 'hono';
import type { CloudflareApp } from '../env';

async function authorized(header: string | undefined, expected: string | undefined) {
  if (!expected || !header?.startsWith('Bearer ')) return false;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(header.slice(7)));
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return hex === expected;
}

export async function readiness(context: Context<CloudflareApp>) {
  context.header('Cache-Control', 'no-store');
  const { RELEASE_SHA, PROBE_DIGEST, ASSETS, LOGOSAI_DB } = context.env;
  if (!RELEASE_SHA || !await authorized(context.req.header('Authorization'), PROBE_DIGEST)) {
    return context.body(null, 404);
  }

  try {
    const home = await ASSETS.fetch(new URL('/', context.req.url).href);
    const html = await home.text();
    if (home.status !== 200 || !html.includes('id="root"') ||
        !html.includes(`name="release" content="${RELEASE_SHA}"`)) {
      return context.json({ status: 'assets unavailable' }, 503);
    }
    await LOGOSAI_DB.prepare('SELECT revision FROM reading_session LIMIT 0').all();
    return context.json({ status: 'ok', release: RELEASE_SHA });
  } catch {
    return context.json({ status: 'unavailable' }, 503);
  }
}
