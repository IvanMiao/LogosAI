import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import dataset from '../../docs/evals/workspace_alpha.jsonl?raw';

const sample = z.object({
  source_text: z.string().min(1),
  anchor_quote: z.string().nullable(),
  skill: z.enum(['close_read', 'explain', 'translate', 'vocab']),
  target_language: z.string().min(1),
  expected_properties: z.array(z.string()).min(1),
  failure_modes: z.array(z.string()).min(1),
});

describe('Workspace Alpha evaluation dataset', () => {
  const rows = dataset.trim().split('\n').filter((line) => line.trim());
  it('covers both analysis contracts', () => {
    expect(rows.length).toBeGreaterThanOrEqual(20);
    const skills = rows.map((line) => JSON.parse(line).skill);
    expect(skills).toEqual(expect.arrayContaining(['explain', 'close_read']));
  });

  it.each(rows)('validates sample %#', (line) => {
    const data = sample.parse(JSON.parse(line));
    if (data.skill !== 'close_read') {
      expect(data.anchor_quote).toBeTruthy();
      expect(data.source_text).toContain(data.anchor_quote);
    }
  });
});
