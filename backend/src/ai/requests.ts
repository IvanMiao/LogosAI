import { z } from 'zod';
import { defaultModel, modelIds, normalizeModelId } from '@logosai/shared/models';

const options = {
  user_language: z.string().default('EN'),
  model: z.preprocess(normalizeModelId, z.enum(modelIds)).default(defaultModel),
};
const source = z.string().min(1).max(2_000_000);
const id = z.string().min(1).max(240);
export const analysisSchema = z.object({
  ...options,
  text: source,
  pdfPages: z.string().min(1).max(3200).optional(),
  paragraphs: z.array(source).nullish(),
});

export const anchorSchema = z.object({
  ...options,
  document: z.object({ id, title: z.string().nullish(), text: source }),
  anchor: z.object({
    id, quote: source,
    start_offset: z.number().int().nonnegative(),
    end_offset: z.number().int().positive(),
    scope: z.enum(['document', 'paragraph', 'selection']).default('selection'),
  }).refine((anchor) => anchor.end_offset > anchor.start_offset),
  skill: z.enum(['explain', 'translate', 'vocab']),
});

export type Analysis = z.infer<typeof analysisSchema>;
export type AnchorRun = z.infer<typeof anchorSchema>;

const tasks = {
  explain: 'Explain the selected passage using the surrounding document as context.',
  translate: "Translate the selected passage into the user's target language. Keep proper nouns and specialist terms clear.",
  vocab: 'Extract and explain the advanced vocabulary, idioms, and fixed phrases that matter for understanding the selected passage.',
};

export function anchorAnalysis({ document, anchor, skill, model, user_language }: AnchorRun): Analysis {
  const text = [
    tasks[skill],
    'Document title: ' + (document.title || 'Untitled document'),
    'Selected passage:\n' + anchor.quote,
    'Full source document:\n' + document.text,
  ].join('\n\n');
  return { text, model, user_language };
}
