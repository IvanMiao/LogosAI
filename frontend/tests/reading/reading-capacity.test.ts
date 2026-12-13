import { expect, it } from 'vitest';
import { exceedsRowBudget } from '@/features/reading/reading-capacity';

it('checks pasted text and the combined raw and normalized close reading quote', () => {
  const text = '读'.repeat(330_000);
  expect(exceedsRowBudget(text, text)).toBe(false);
  expect(exceedsRowBudget(text, text + 'a')).toBe(true);
  expect(exceedsRowBudget('读'.repeat(700_000))).toBe(true);
});
