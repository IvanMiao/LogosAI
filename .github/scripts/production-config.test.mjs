import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { writeProductionConfig } from './production-config.mjs';

const env = {
  PRODUCTION_ORIGIN: 'https://app.example.com',
  WORKER_NAME: 'example-worker',
  D1_DATABASE_NAME: 'example-db',
  D1_DATABASE_ID: '12345678-1234-4321-8765-123456789abc',
};

function temporaryDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'deployment-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('deploy and readiness share a target without embedding credentials', t => {
  const dir = temporaryDirectory(t);
  writeProductionConfig({ ...env, CLOUDFLARE_API_TOKEN: 'never-copy' }, dir);
  const read = name => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  const deploy = read('wrangler.production.json');
  const probe = read('readiness.production.json');
  assert.equal(deploy.name, env.WORKER_NAME);
  assert.equal(deploy.workers_dev, false);
  assert.deepEqual(deploy.vars, { BETTER_AUTH_URL: env.PRODUCTION_ORIGIN, TRUSTED_ORIGINS: env.PRODUCTION_ORIGIN });
  assert.deepEqual(deploy.d1_databases, [{
    binding: 'LOGOSAI_DB', migrations_dir: 'migrations',
    database_id: env.D1_DATABASE_ID, database_name: env.D1_DATABASE_NAME,
  }]);
  assert.deepEqual(probe.services, [{ binding: 'PRODUCTION', service: deploy.name, remote: true }]);
  assert.doesNotMatch(JSON.stringify([deploy, probe]), /never-copy|localhost/);
});

test('missing, malformed and local targets fail before any file is written', t => {
  const dir = temporaryDirectory(t);
  for (const key of Object.keys(env)) {
    assert.throws(() => writeProductionConfig({ ...env, [key]: '' }, dir), new RegExp(key));
  }
  for (const invalid of [
    { PRODUCTION_ORIGIN: 'http://localhost:5173' },
    { PRODUCTION_ORIGIN: 'https://localhost' },
    { PRODUCTION_ORIGIN: 'https://127.0.0.1' },
    { PRODUCTION_ORIGIN: 'https://app.example.com/path' },
    { PRODUCTION_ORIGIN: 'https://user:pass@app.example.com' },
    { WORKER_NAME: 'logosai-local' },
    { D1_DATABASE_NAME: 'logosai-local' },
    { D1_DATABASE_ID: '00000000-0000-0000-0000-000000000001' },
    { D1_DATABASE_ID: 'invalid' },
  ]) {
    assert.throws(() => writeProductionConfig({ ...env, ...invalid }, dir), /invalid/);
  }
  assert.deepEqual(readdirSync(dir), []);
});
