export const models = {
  'gemini-2.5-flash': { label: 'Gemini 2.5 Flash', sampling: { temperature: 0.3 } },
  'gemini-2.5-pro': { label: 'Gemini 2.5 Pro', sampling: { temperature: 0.3 } },
  'gemini-4-carbon': { label: 'Gemini 4 Carbon', sampling: { maxOutputTokens: 32768 } },
  'gemini-4-hydrogen': { label: 'Gemini 4 Hydrogen', sampling: { maxOutputTokens: 65536 } },
  'gemini-4-neon': { label: 'Gemini 4 Neon', sampling: { maxOutputTokens: 65536 } },
} as const;

export type AnalysisModel = keyof typeof models;
export const modelIds = Object.keys(models) as AnalysisModel[];
export const defaultModel: AnalysisModel = 'gemini-2.5-flash';
export const detectionModel = 'gemini-2.5-flash-lite';

export function readingDetectionModel(model: AnalysisModel) {
  return model === 'gemini-4-carbon' || model === 'gemini-4-neon' || model === 'gemini-4-hydrogen'
    ? 'gemini-4-hydrogen' : detectionModel;
}

export function isAnalysisModel(value: string): value is AnalysisModel {
  return modelIds.some((id) => id === value);
}

// Older saved preferences and open browser tabs may still send the retired ID.
export function normalizeModelId(value: unknown): unknown {
  return value === 'gemini-4-argon' ? 'gemini-4-carbon' : value;
}
