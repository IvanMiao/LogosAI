import type { ReadingAnchor as TextAnchor } from '@logosai/shared/reading';
export type { AnchorScope, ReadingAnchor as TextAnchor } from '@logosai/shared/reading';
export type AnchorSkill = 'explain' | 'translate' | 'vocab';

export interface ResolvedAnchor {
  startOffset: number;
  endOffset: number;
  quote: string;
}

export interface AnchorStorageState {
  anchorsById: Record<string, TextAnchor>;
  activeAnchorId: string | null;
  activeAnchorIdByDocumentId?: Record<string, string | null>;
}
