import { describe, expect, it } from 'vitest';
import { isForwardedAiPath } from '../src/gateway/ai-gateway';

describe('AI gateway path allowlist', () => {
  it('allows only active streaming AI endpoints', () => {
    expect(isForwardedAiPath('/api/analyze/stream')).toBe(true);
    expect(isForwardedAiPath('/api/anchors/run')).toBe(true);
    expect(isForwardedAiPath('/api/analyze')).toBe(false);
    expect(isForwardedAiPath('/api/anchors/explain')).toBe(false);
    expect(isForwardedAiPath('/api/admin')).toBe(false);
  });
});
