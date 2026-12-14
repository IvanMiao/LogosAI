import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setupLocal } from './setup-local.mjs';

test('local setup generates keys once and never replaces an existing or lost key', t => {
  const directory = mkdtempSync(join(tmpdir(), 'logosai-setup-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, '.env');
  copyFileSync('backend/.env.example', path + '.example');
  setupLocal(directory);
  const original = readFileSync(path, 'utf8');
  setupLocal(directory);
  assert.equal(readFileSync(path, 'utf8'), original);
  writeFileSync(path, 'BETTER_AUTH_SECRET=incomplete');
  assert.throws(() => setupLocal(directory), /auth secret/);
  assert.equal(readFileSync(path, 'utf8'), 'BETTER_AUTH_SECRET=incomplete');
  rmSync(path);
  mkdirSync(join(directory, '.wrangler/state/v3/d1'), { recursive: true });
  assert.throws(() => setupLocal(directory), /Restore/);
});

test('setup migrates the original config with local D1 and refuses conflicting files', t => {
  const directory = mkdtempSync(join(tmpdir(), 'logosai-migrate-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, '.env');
  const legacy = join(directory, '.dev.vars');
  copyFileSync('backend/.env.example', path + '.example');
  setupLocal(directory);
  const original = readFileSync(path, 'utf8');
  mkdirSync(join(directory, '.wrangler/state/v3/d1'), { recursive: true });
  writeFileSync(legacy, original);
  writeFileSync(path, 'different');
  assert.throws(() => setupLocal(directory), /Merge/);
  assert.equal(readFileSync(path, 'utf8'), 'different');
  rmSync(path);
  setupLocal(directory);
  assert.equal(readFileSync(path, 'utf8'), original);
  assert.throws(() => readFileSync(legacy), { code: 'ENOENT' });
});
