import { expect, it } from 'vitest';
import { preparePdf, sourceBlocks } from '../src/ai/pdf-preparation';

const input = ['Freedom is', '27', 'not ease.', 'Why?'];

it('repairs only the reading copy and keeps exact original addresses', () => {
  expect(preparePdf(input, { merge: [[1, 3]], discard: [2] }, '26-28')).toEqual([
    { tag: 'P1,P3', text: 'Freedom is not ease.' },
    { tag: 'P4', text: 'Why?' },
  ]);
  expect(input[1]).toBe('27');
});

it.each([
  { merge: [[1, 3]], discard: [] },
  { merge: [[1, 3]], discard: [2, 4] },
  { merge: [[1, 3], [3, 4]], discard: [2] },
  { merge: [[3, 1]], discard: [2] },
  { merge: [[1, 3]], discard: [2], genre: 'Poem' },
  { merge: [[1, 3]], discard: [2, 20] },
  { merge: [[1, 3]], discard: ['2'] },
  { merge: [], discard: [2] },
])('preserves the source for unsafe suggestions %j', plan => {
  expect(preparePdf(input, plan, '27')).toEqual(sourceBlocks(input));
});

it('preserves sentence boundaries and joins Chinese without spaces', () => {
  const text = ['最初', '我们', '相遇。', '后来'];
  expect(preparePdf(text, { merge: [[1, 2, 3]], discard: [] })[0].text).toBe('最初我们相遇。');
  expect(preparePdf(text, { merge: [[3, 4]], discard: [] })).toEqual(sourceBlocks(text));
});

it('keeps numbers outside the imported page range even inside a sentence', () => {
  const text = ['There were', '27', 'people.'];
  expect(preparePdf(text, { merge: [[1, 3]], discard: [2] }, '2-5')).toEqual(sourceBlocks(text));
});
