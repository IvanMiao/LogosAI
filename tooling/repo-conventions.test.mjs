import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  validateCiWorkflows,
  validateDesignTokens,
  validateLockfiles,
  validateRepoPath,
  validateTsconfigs,
} from './repo-conventions.mjs';

const ROOT = resolve(import.meta.dirname, '..');

function stripJsonComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/,(\s*[}\]])/g, '$1');
}

function readJson(relPath) {
  return JSON.parse(stripJsonComments(readFileSync(resolve(ROOT, relPath), 'utf8')));
}

test('validateRepoPath accepts valid naming conventions and standard exemptions', () => {
  for (const path of [
    'frontend/components/Header.tsx',
    'frontend/pages/workspace/components/CloseReadingPane.tsx',
    'frontend/components/ui/search-field.tsx',
    'frontend/components/ui/button-variants.ts',
    'frontend/pages/workspace/useWorkspace.ts',
    'frontend/pages/workspace/useReadingView.tsx',
    'frontend/utils/class-name.ts',
    'frontend/types/vite-env.d.ts',
    'frontend/vite.config.ts',
    'frontend/index.tsx',
    'frontend/tests/workspace/workspace-journey.test.tsx',
    'backend/tests/d1-migration-history.test.mjs',
    'backend/migrations/0008_add_index.sql',
    'docs/architecture.md',
    'docs/adr/0001-cloud-auth-and-reading-sessions.md',
    'docs/evals/workspace_alpha.jsonl',
    'README.md',
    'AGENTS.md',
    'Makefile',
    'backend/Dockerfile',
    'eslint.config.mjs',
  ]) {
    assert.equal(validateRepoPath(path), null, path);
  }
});

test('validateRepoPath rejects naming violations across layers', () => {
  for (const path of [
    'frontend/components/header-bar.tsx',
    'frontend/components/ui/SearchField.tsx',
    'frontend/pages/workspace/use_workspace.ts',
    'frontend/pages/workspace/WorkspaceHelpers.ts',
    'frontend/tests/workspace/WorkspaceJourney.test.tsx',
    'backend/migrations/add-index.sql',
    'docs/ArchitectureNotes.md',
    'docs/logo_v2.png',
  ]) {
    assert.notEqual(validateRepoPath(path), null, `expected rejection for ${path}`);
  }
});

test('validateLockfiles requires one root package-lock.json', () => {
  assert.deepEqual(validateLockfiles(['package-lock.json', 'frontend/package.json']), []);
  assert.equal(validateLockfiles(['frontend/package.json']).length, 1);
  assert.equal(validateLockfiles(['package-lock.json', 'frontend/package-lock.json']).length, 1);
});

test('validateTsconfigs enforces strict TypeScript across workspaces', () => {
  const base = { compilerOptions: { strict: true } };
  const valid = [{ path: 'frontend/tsconfig.json', config: { extends: '../tsconfig.base.json' } }];
  assert.deepEqual(validateTsconfigs(base, valid), []);
  assert.equal(validateTsconfigs({ compilerOptions: { strict: false } }, valid).length, 1);
  assert.equal(validateTsconfigs(base, [
    { path: 'frontend/tsconfig.json', config: { extends: '../tsconfig.base.json', compilerOptions: { strict: false } } },
  ]).length, 1);
  assert.equal(validateTsconfigs(base, [
    { path: 'backend/tsconfig.json', config: { compilerOptions: { strict: true } } },
  ]).length, 1);
});

test('validateCiWorkflows blocks remote D1 migrations while allowing local checks and comments', () => {
  assert.deepEqual(validateCiWorkflows([
    { path: '.github/workflows/ci.yml', content: '# never run db:migrate:remote\nrun: npm run check:db\n' },
  ]), []);
  assert.equal(validateCiWorkflows([
    { path: '.github/workflows/ci.yml', content: 'run: npm run db:migrate:remote -w backend\n' },
  ]).length, 1);
  assert.equal(validateCiWorkflows([
    { path: '.github/workflows/deploy.yml', content: 'run: npx wrangler d1 migrations apply example-database --remote\n' },
  ]).length, 1);
});

test('validateDesignTokens catches missing dark/root tokens and unregistered shadows', () => {
  const validCss = `
    @theme { --shadow-hard: 4px 4px 0 0 var(--border); }
    @theme inline { --color-paper: var(--paper); }
    :root { --paper: #fff; }
    .dark { --paper: #111; }
  `;
  const validCn = "extendTailwindMerge({ extend: { classGroups: { shadow: [{ shadow: ['hard'] }] } } });";
  assert.deepEqual(validateDesignTokens(validCss, validCn), []);

  const brokenCss = `
    @theme { --shadow-hard: 4px 4px 0 0 var(--border); --shadow-xl: 8px 8px 0 0 var(--border); }
    @theme inline { --color-paper: var(--paper); --color-card: var(--card); }
    :root { --paper: #fff; }
    .dark { --card: #111; }
  `;
  const errors = validateDesignTokens(brokenCss, validCn);
  assert.equal(errors.length, 3);
  assert.ok(errors.some((e) => e.includes('--card') && e.includes(':root')));
  assert.ok(errors.some((e) => e.includes('--paper') && e.includes('.dark')));
  assert.ok(errors.some((e) => e.includes('"xl"')));
});

test('repository tracked files satisfy naming, lockfile, strictness, design token, and CI workflow invariants', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);

  const namingErrors = tracked.map(validateRepoPath).filter(Boolean);
  assert.deepEqual(namingErrors, []);
  assert.deepEqual(validateLockfiles(tracked), []);

  const baseConfig = readJson('tsconfig.base.json');
  const workspaceConfigs = ['frontend/tsconfig.json', 'backend/tsconfig.json', 'packages/shared/tsconfig.json']
    .map((path) => ({ path, config: readJson(path) }));
  assert.deepEqual(validateTsconfigs(baseConfig, workspaceConfigs), []);

  const workflows = tracked
    .filter((path) => path.startsWith('.github/workflows/') && /\.ya?ml$/.test(path))
    .map((path) => ({ path, content: readFileSync(resolve(ROOT, path), 'utf8') }));
  assert.deepEqual(validateCiWorkflows(workflows), []);

  const css = readFileSync(resolve(ROOT, 'frontend/index.css'), 'utf8');
  const classNameSource = readFileSync(resolve(ROOT, 'frontend/utils/class-name.ts'), 'utf8');
  assert.deepEqual(validateDesignTokens(css, classNameSource), []);
});
