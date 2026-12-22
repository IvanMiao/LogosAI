import { describe, expect, it } from 'vitest';
import {
  formatRevisionEtag,
  matchesIfNoneMatch,
  parseRevisionIfMatch,
} from '../src/http/etag';

describe('HTTP revision ETag helpers', () => {
  it('formats and parses valid If-Match revision headers', () => {
    expect(formatRevisionEtag(3)).toBe('"3"');
    expect(parseRevisionIfMatch('"0"')).toBe(0);
    expect(parseRevisionIfMatch('"42"')).toBe(42);
  });

  it('rejects missing, malformed, or unsafe If-Match revision headers', () => {
    expect(() => parseRevisionIfMatch(undefined)).toThrowError(/Reload LogosAI/);
    expect(() => parseRevisionIfMatch('3')).toThrowError(/Reload LogosAI/);
    expect(() => parseRevisionIfMatch('W/"3"')).toThrowError(/Reload LogosAI/);
    expect(() => parseRevisionIfMatch(`"${'9'.repeat(25)}"`)).toThrowError(/valid reading revision/);
  });

  it('matches exact, weak, comma-separated, and wildcard If-None-Match headers', () => {
    const etag = formatRevisionEtag(3);
    expect(matchesIfNoneMatch('"3"', etag)).toBe(true);
    expect(matchesIfNoneMatch('W/"3"', etag)).toBe(true);
    expect(matchesIfNoneMatch(' "1" , W/"3" , "4" ', etag)).toBe(true);
    expect(matchesIfNoneMatch('*', etag)).toBe(true);
  });

  it('rejects non-matching, unquoted, empty, or malformed If-None-Match headers', () => {
    const etag = formatRevisionEtag(3);
    expect(matchesIfNoneMatch(undefined, etag)).toBe(false);
    expect(matchesIfNoneMatch('', etag)).toBe(false);
    expect(matchesIfNoneMatch('"2"', etag)).toBe(false);
    expect(matchesIfNoneMatch('"30"', etag)).toBe(false);
    expect(matchesIfNoneMatch('3', etag)).toBe(false);
    expect(matchesIfNoneMatch('w/"3"', etag)).toBe(false);
  });
});
