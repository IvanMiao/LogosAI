import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('CI targets fail safe and deploy changes since the last successful release', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'logosai-targets-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (command, ...args) => execFileSync(command, args, { cwd, encoding: 'utf8' }).trim();
  const git = (...args) => run('git', ...args);
  const target = (name, base) => run('bash', join(import.meta.dirname, name + '-targets.sh'), base);
  function commit(path, content) {
    writeFileSync(join(cwd, path), content);
    git('add', '.');
    git('commit', '-qm', path);
    return git('rev-parse', 'HEAD');
  }
  git('init', '-q');
  git('config', 'user.name', 'CI');
  git('config', 'user.email', 'ci@example.invalid');
  mkdirSync(join(cwd, 'backend/migrations'), { recursive: true });
  mkdirSync(join(cwd, 'docs/evals'), { recursive: true });
  const base = commit('backend/app.ts', 'a');
  const docs = commit('README.md', 'docs');
  assert.match(target('check', base), /checks=false\nmigrations=false/);
  assert.match(target('check', ''), /checks=true\nmigrations=true/);
  assert.equal(target('deploy', base), 'worker=false');
  assert.equal(target('deploy', ''), 'worker=true');
  commit('backend/app.ts', 'b');
  assert.match(target('check', docs), /checks=true\nmigrations=false/);
  const reverted = commit('backend/app.ts', 'a');
  commit('docs/evals/example.jsonl', '{}');
  assert.match(target('check', reverted), /checks=true/);
  assert.equal(target('deploy', docs), 'worker=true');
  commit('backend/migrations/0001_test.sql', 'SELECT 1;');
  assert.match(target('check', reverted), /checks=true\nmigrations=true/);
});
