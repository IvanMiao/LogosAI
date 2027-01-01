import { describe, expect, it } from 'vitest';
import { markerProblem, normalizeMarkers } from '../src/ai/close-reading';

describe('close reading alignment', () => {
  it.each([
    ['OVERVIEW P1 P2 SYNTHESIS', undefined],
    ['OVERVIEW P1 SYNTHESIS', 'missing P2'],
    ['OVERVIEW P1 P1 P2 SYNTHESIS', 'repeated P1'],
    ['OVERVIEW P1 P2 P3 SYNTHESIS', 'unexpected P3'],
    ['OVERVIEW P2 P1 SYNTHESIS', 'tags out of order'],
  ])('checks %s', (tags, problem) => {
    const text = tags.split(' ').map((tag) => `[[${tag}]]`).join('\nBody\n');
    expect(markerProblem(text, ['P1', 'P2'])).toBe(problem);
  });

  it('repairs common malformed tags and leaves inline citations alone', () => {
    expect(normalizeMarkers('`[[P1]]` One\n**[[P2]**\nSee `[[P1]]`.'))
      .toBe('[[P1]]\nOne\n[[P2]]\nSee `[[P1]]`.');
  });
});

it('rejects empty commentary even if all the markers are present', () => {
  expect(markerProblem('[[OVERVIEW]]\n[[P1,P3]]\n\n[[SYNTHESIS]]', ['P1,P3'])).toBe('empty P1,P3');
});
