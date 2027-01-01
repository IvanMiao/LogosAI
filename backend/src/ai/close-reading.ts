import { MARKER_LINE } from '@logosai/shared/markers';

export function numberParagraphs(paragraphs: string[]): string {
  return paragraphs.map((text, i) => `[[P${i + 1}]]\n${text}`).join('\n\n');
}

export function normalizeMarkers(text: string): string {
  return text.replace(MARKER_LINE, (_, tag: string, rest: string) =>
    rest.trim() ? `[[${tag}]]\n${rest.trim()}` : `[[${tag}]]`);
}

export function markerProblem(text: string, tags: string[]): string | undefined {
  const markers = Array.from(text.matchAll(MARKER_LINE));
  const found = markers.map(match => match[1]);
  const expected = ['OVERVIEW', ...tags, 'SYNTHESIS'];
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const tag of found) {
    if (seen.has(tag)) repeated.add(tag);
    seen.add(tag);
  }
  const missing = expected.filter((tag) => !seen.has(tag));
  if (missing.length) return 'missing ' + missing.slice(0, 5).join(', ');
  if (repeated.size) return 'repeated ' + [...repeated].sort().slice(0, 5).join(', ');
  const valid = new Set(expected);
  const extra = found.filter((tag) => !valid.has(tag));
  if (extra.length) return 'unexpected ' + extra.slice(0, 5).join(', ');
  if (found.some((tag, i) => tag !== expected[i])) return 'tags out of order';
  for (let i = 1; i < markers.length - 1; i++) {
    const marker = markers[i];
    if (!text.slice(marker.index + marker[0].length, markers[i + 1].index).trim()) return 'empty ' + marker[1];
  }
}

export function retryInstruction(problem: string): string {
  return `A previous attempt broke the output structure (${problem}). Write the `
    + 'lecture again and follow the Output Structure exactly: every tag alone '
    + 'on its own line, `[[OVERVIEW]]` first, then one block for each '
    + 'paragraph tag in order, then `[[SYNTHESIS]]`.';
}
