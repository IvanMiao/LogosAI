import { expect, it } from 'vitest';
import { createApp } from '../src/app';

it('reports Worker liveness without credentials or database bindings', async () => {
  const response = await createApp().request('/api/health');

  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({ status: 'ok' });
});

it('restricts readiness and checks matching assets and a readable D1 schema', async () => {
  const app = createApp();
  const env = {
    RELEASE_SHA: 'new',
    PROBE_DIGEST: '2bb80d537b1da3e38bd30361aa855686bde0eacd7162fef6a25fe97bf527a25b',
    ASSETS: { fetch: async () => new Response('<meta name="release" content="new"><div id="root">') },
    LOGOSAI_DB: { prepare: () => ({ all: async () => ({ results: [] }) }) },
  };
  const probe = (token: string) => app.request('/api/ready', {
    headers: { Authorization: 'Bearer ' + token },
  }, env);
  expect((await probe('wrong')).status).toBe(404);
  expect(await (await probe('secret')).json()).toEqual({ status: 'ok', release: 'new' });
  env.RELEASE_SHA = 'other';
  expect((await probe('secret')).status).toBe(503);
  env.RELEASE_SHA = 'new';
  env.LOGOSAI_DB.prepare = () => { throw new Error('D1 offline'); };
  expect((await probe('secret')).status).toBe(503);
});
