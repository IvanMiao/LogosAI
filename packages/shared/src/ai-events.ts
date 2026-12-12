export type AnalysisStreamStage = 'detect' | 'correct' | 'interpret' | 'retry';

export interface AnchorIdentity {
  request_id: string;
  trace_id: string;
  anchor_id: string;
}

export interface AiPayloads {
  stage: { stage: AnalysisStreamStage };
  thinking: { delta: string };
  chunk: { delta: string };
  done: { result: string };
  error: { message: string };
}

export type AiEvent = {
  [K in keyof AiPayloads]: { event: K } & AiPayloads[K]
}[keyof AiPayloads];
