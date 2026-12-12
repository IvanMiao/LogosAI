import assert from 'node:assert/strict';
import test from 'node:test';
import { Linter } from 'eslint';
import { importBoundaries } from './import-boundaries.mjs';

const linter = new Linter();
const config = {
  files: ['**/*.ts'],
  plugins: { project: { rules: { boundaries: importBoundaries } } },
  rules: { 'project/boundaries': 'error' },
};

for (const [filename, source] of [
  ['frontend/client-api/request.ts', "import '@/pages/auth'"],
  ['frontend/features/auth/index.ts', "export * from '../../pages/auth'"],
  ['frontend/pages/workspace/components/panel.ts', "import('../../../client-api/cloud-api')"],
  ['frontend/app/main.ts', "import '../../backend/src/app'"],
  ['backend/src/app.ts', "import '../../frontend/types'"],
  ['backend/src/ai/pipeline.ts', "import 'hono/streaming'"],
  ['packages/shared/src/models.ts', "export { useState } from 'react'"],
]) {
  test(`${filename} blocks ${source}`, () => {
    const messages = linter.verify(source, config, { filename });
    assert.deepEqual(messages.map((message) => message.ruleId), ['project/boundaries']);
  });
}

test('allows shared contracts and route adapters', () => {
  assert.deepEqual(linter.verify("import '@logosai/shared/models'; import 'hono';",
    config, { filename: 'backend/src/ai/ai-routes.ts' }), []);
  assert.deepEqual(linter.verify("import './models';", config, { filename: 'packages/shared/src/index.ts' }), []);
});
