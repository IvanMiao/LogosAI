import { expect, it } from 'vitest';
import { preparePdf, sourceBlocks } from '../src/ai/pdf-preparation';

const input = ['Freedom is', '27', 'not ease.', 'Why?'];

it('repairs one boundary without honoring invalid discards or out-of-range ids', () => {
  const plan = { joinAfter: [1, '2', 3, 5], discard: [2, 4, 99] };
  expect(preparePdf(input, plan, '26-28')).toEqual([
    { tag: 'P1,P3', text: 'Freedom is not ease.' },
    { tag: 'P4', text: 'Why?' },
  ]);
  expect(input[1]).toBe('27');
});

it.each([
  { joinAfter: [1], discard: [] },
  { joinAfter: [1], discard: [2], genre: 'Poem' },
  { joinAfter: [1], discard: ['2'] },
  { joinAfter: [], discard: [2] },
  { joinAfter: null, discard: [2] },
])('preserves the source for unsafe suggestions %j', plan => {
  expect(preparePdf(input, plan, '27')).toEqual(sourceBlocks(input));
});

it('preserves sentence boundaries and joins Chinese without spaces', () => {
  const text = ['最初', '我们', '相遇。', '后来'];
  expect(preparePdf(text, { joinAfter: [1, 2, 3] })[0].text).toBe('最初我们相遇。');
  expect(preparePdf(text, { joinAfter: [3] })).toEqual(sourceBlocks(text));
});

it('keeps numbers outside the imported page range even inside a sentence', () => {
  const text = ['There were', '27', 'people.'];
  expect(preparePdf(text, { joinAfter: [1], discard: [2] }, '2-5')).toEqual(sourceBlocks(text));
});

it('retains the footnote, call address, punctuation and ordinal suffix', () => {
  const text = ['Word', '1', ', next.', '1. Note XVII', 'e', 'siècle.'];
  expect(preparePdf(text, { discard: [2, 4, 5] }, '1')).toEqual([
    { tag: 'P1,P2,P3', text: 'Word[1], next.' },
    { tag: 'P4,P5,P6', text: '1. Note XVIIe siècle.' },
  ]);
});

it('drops only identified broken-word hyphens and retains compound hyphens', () => {
  const text = ['tra-', 'ditionnelles.', 'self-', 'aware.'];
  const plan = { joinAfter: [1, 3], dehyphenateAfter: [1] };
  expect(preparePdf(text, plan).map(b => b.text)).toEqual(['traditionnelles.', 'self-aware.']);
});

it('limits consecutive joins without losing source addresses', () => {
  const text = Array<string>(10).fill('a');
  const joinAfter = text.map((_, i) => i + 1);
  expect(preparePdf(text, { joinAfter }).map(b => b.tag)).toEqual(['P1,P2,P3,P4,P5,P6,P7,P8', 'P9,P10']);
});

it('reserves an address for the rest of a word at the group size limit', () => {
  const text = [...Array<string>(7).fill('a'), 'éco-', 'nomique.'];
  const joinAfter = text.map((_, i) => i + 1);
  expect(preparePdf(text, { joinAfter, dehyphenateAfter: [8] })[1])
    .toEqual({ tag: 'P8,P9', text: 'économique.' });
});

it('keeps linked names after a line-end word together', () => {
  const text = [...Array<string>(6).fill('a'), 'bro-', 'ken for Jane', 'Doe.'];
  const joinAfter = text.map((_, i) => i + 1);
  expect(preparePdf(text, { joinAfter, dehyphenateAfter: [7] })[1].text).toBe('broken for Jane Doe.');
});
