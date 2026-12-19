import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();

for (const file of ['frontend/app/App.tsx', 'backend/src/app.ts', 'packages/shared/src/models.ts']) {
  test(`${file} enforces typed safety and complexity limits`, async () => {
    const { rules } = await eslint.calculateConfigForFile(file);
    for (const name of [
      '@typescript-eslint/no-floating-promises',
      '@typescript-eslint/no-misused-promises',
      '@typescript-eslint/no-unsafe-assignment',
      'project/import-boundaries',
      'no-nested-ternary',
    ]) {
      assert.equal(rules[name][0], 2, name);
    }
    assert.deepEqual(rules.complexity, [2, 10]);
    assert.deepEqual(rules['max-depth'], [2, 3]);
    assert.equal(rules['max-lines-per-function'][0], 1);
  });
}

test('Hooks checks cover TypeScript hooks, JSX checks only apply to React views', async () => {
  const hook = await eslint.calculateConfigForFile('frontend/pages/workspace/useWorkspace.ts');
  const view = await eslint.calculateConfigForFile('frontend/app/App.tsx');
  const worker = await eslint.calculateConfigForFile('backend/src/app.ts');
  assert.equal(hook.rules['react-hooks/exhaustive-deps'][0], 2);
  assert.equal(hook.rules['react-you-might-not-need-an-effect/no-derived-state'][0], 2);
  assert.equal(view.rules['react-x/no-unstable-context-value'][0], 2);
  assert.equal(view.rules['react-x/no-leaked-conditional-rendering'][0], 2);
  assert.equal(worker.rules['react-hooks/exhaustive-deps'], undefined);
  assert.equal(worker.rules['react-x/no-unstable-context-value'], undefined);
});

test('views use shared text fields while specialized native inputs remain available', async () => {
  const code = `
    export const Fields = () => <>
      <input /><input type="email" /><input type="search" /><textarea />
      <input type="checkbox" /><input type="file" /><input type="range" />
    </>;
  `;
  for (const [filePath, count] of [['frontend/app/App.tsx', 4], ['frontend/components/ui/input.tsx', 0]]) {
    const [result] = await eslint.lintText(code, { filePath });
    assert.equal(result.messages.filter(message => message.ruleId === 'no-restricted-syntax').length, count);
  }
});
