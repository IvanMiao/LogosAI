import authSchema from '../migrations/0001_better_auth.sql?raw';
import appSchema from '../migrations/0002_app_schema.sql?raw';
import { defaultModel, modelIds } from '@logosai/shared/models';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { Miniflare } from 'miniflare';
import { unstable_splitSqlQuery as splitSql } from 'wrangler';
import { accountRoutes } from '../src/account/account-routes';
import type { CloudflareApp, CloudflareBindings } from '../src/env';
import { handleApiError } from '../src/http/error-response';

const runtime = new Miniflare({
  modules: true,
  script: 'export default { fetch() { return new Response(); } }',
  compatibilityDate: '2026-08-08',
  d1Databases: ['DB'],
});
let database: D1Database;
const app = new Hono<CloudflareApp>();
app.use('*', async (context, next) => {
  context.set('user', { id: 'reader', name: 'Reader', email: 'reader@example.invalid' });
  await next();
});
app.route('/api/account', accountRoutes);
app.onError(handleApiError);

async function executeSql(sql: string): Promise<void> {
  for (const statement of splitSql(sql)) {
    await database.prepare(statement).run();
  }
}

beforeAll(async () => {
  database = await runtime.getD1Database('DB') as unknown as D1Database;
  await executeSql(authSchema);
  await executeSql(appSchema);
  await database.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)')
    .bind('reader', 'Reader', 'reader@example.invalid', 0, 0, 0).run();
  await database.prepare('INSERT INTO user_settings (user_id, model, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .bind('reader', 'gemini-2.5-pro', 100, 200).run();
  await database.prepare(
    `INSERT INTO user_provider_credential (
       user_id, provider, encrypted_api_key, api_key_iv, api_key_hint,
       encryption_key_version, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind('reader', 'gemini', 'encrypted-value', 'test-iv', '•••• alue', 1, 100, 200).run();
}, 30_000);
afterAll(() => runtime.dispose());

function request(method = 'GET', body?: object, path = '/api/account/settings') {
  return app.request(path, {
    method,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  }, { LOGOSAI_DB: database, CREDENTIALS_ENCRYPTION_KEY: btoa('k'.repeat(32)) } as CloudflareBindings);
}

describe('account model and credential persistence', () => {
  it.each(modelIds)(
    'saves and reloads %s without touching the stored provider credential', async (model) => {
      const response = await request('PUT', { model });
      expect(response.status).toBe(200);
      const publicSettings = { model, hasApiKey: true, apiKeyHint: '•••• alue', updatedAt: expect.any(String) };
      expect(await response.json()).toEqual({ settings: publicSettings });
      expect(await (await request()).json()).toEqual({ settings: publicSettings });
      expect(await database.prepare(
        'SELECT encrypted_api_key, api_key_iv, encryption_key_version, created_at FROM user_provider_credential WHERE user_id = ? AND provider = ?',
      ).bind('reader', 'gemini').first())
        .toEqual({ encrypted_api_key: 'encrypted-value', api_key_iv: 'test-iv', encryption_key_version: 1, created_at: 100 });
    },
  );

  it('loads legacy Argon settings as Carbon and saves the current ID', async () => {
    await database.prepare('UPDATE user_settings SET model = ?').bind('gemini-4-argon').run();
    expect(await (await request()).json()).toMatchObject({ settings: { model: 'gemini-4-carbon' } });
    expect((await request('PUT', { model: 'gemini-4-argon' })).status).toBe(200);
    expect(await database.prepare('SELECT model FROM user_settings').first('model')).toBe('gemini-4-carbon');
  });

  it('validates models at the API boundary and falls back for retired IDs', async () => {
    const response = await request('PUT', { model: 'gemini-4' });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: 'INVALID_SETTINGS' });
    await database.prepare('UPDATE user_settings SET model = ?').bind('retired').run();
    expect(await (await request()).json()).toMatchObject({ settings: { model: defaultModel } });
  });

  it('clears the provider credential while keeping model settings', async () => {
    const cleared = await request('DELETE', undefined, '/api/account/api-key');
    expect(cleared.status).toBe(204);
    expect(await (await request()).json()).toMatchObject({
      settings: { hasApiKey: false, apiKeyHint: null },
    });
    expect(await database.prepare('SELECT * FROM user_provider_credential WHERE user_id = ?').bind('reader').first())
      .toBeNull();
  });
});
