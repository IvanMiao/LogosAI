import { describe, expect, it } from 'vitest';
import { parseSseBlock } from '@/utils/parse-sse';

describe('parseSseBlock', () => {
  it('defaults unnamed events to message, joins multiline data, and skips comments', () => {
    expect(parseSseBlock('data: {"key":"val"}')).toEqual({
      event: 'message',
      data: '{"key":"val"}',
    });
    expect(parseSseBlock(': comment\nevent: chunk\n: note\ndata: line1\ndata: line2')).toEqual({
      event: 'chunk',
      data: 'line1\nline2',
    });
  });

  it('returns null for empty or comment-only blocks', () => {
    expect(parseSseBlock('')).toBeNull();
    expect(parseSseBlock(': stream-start')).toBeNull();
  });
});
