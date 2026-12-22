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

test('Button and native button rules enforce explicit type and icon accessible names', async () => {
  const code = `
    import type { ComponentProps } from 'react';
    import { Button } from '@/components/ui/button';
    export const Controls = (props: ComponentProps<'button'>) => <>
      <button>Bad native</button>
      <Button>Bad button</Button>
      <Button type="button" size="icon"><span>x</span></Button>
      <button type="button">Good native</button>
      <Button type="submit">Good submit</Button>
      <Button asChild><a href="/">Good link</a></Button>
      <Button type="button" size="icon" aria-label="Close"><span>x</span></Button>
      <Button type="button" size="icon" aria-labelledby="close-id"><span>x</span></Button>
      <button {...props}>Spread native</button>
      <Button {...props}>Spread button</Button>
    </>;
  `;
  const [view] = await eslint.lintText(code, { filePath: 'frontend/app/App.tsx' });
  const [primitive] = await eslint.lintText(code, { filePath: 'frontend/components/ui/button.tsx' });
  assert.equal(view.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length, 3);
  assert.equal(primitive.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length, 0);
});

test('floating promises require explicit rejection handling even with void', async () => {
  const code = `
    export async function run(task: () => Promise<void>) {
      void task();
      void task().then(() => undefined);
      await task();
      task().catch(() => undefined);
      task().then(() => undefined, () => undefined);
      return task();
    }
  `;
  const [result] = await eslint.lintText(code, { filePath: 'frontend/utils/formatters.ts' });
  const floating = result.messages.filter((m) => m.ruleId === '@typescript-eslint/no-floating-promises');
  assert.equal(floating.length, 2);
});

test('AI pipeline modules forbid console logging while HTTP error handling allows it', async () => {
  const code = `export function log(value: string) { console.error(value); }`;
  const [ai] = await eslint.lintText(code, { filePath: 'backend/src/ai/pipeline.ts' });
  const [http] = await eslint.lintText(code, { filePath: 'backend/src/http/error-response.ts' });
  assert.equal(ai.messages.filter((m) => m.ruleId === 'no-console').length, 1);
  assert.equal(http.messages.filter((m) => m.ruleId === 'no-console').length, 0);
});

test('frontend code uses copyTextToClipboard instead of raw navigator.clipboard.writeText', async () => {
  const code = `export function copy(text: string) { return navigator.clipboard.writeText(text); }`;
  const [view] = await eslint.lintText(code, { filePath: 'frontend/app/App.tsx' });
  const [util] = await eslint.lintText(code, { filePath: 'frontend/utils/clipboard.ts' });
  assert.equal(view.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length, 1);
  assert.equal(util.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length, 0);
});
