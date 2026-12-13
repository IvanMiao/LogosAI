import type { ReadingArtifact, ArtifactStatus } from '@logosai/shared/reading';
import type { AnalysisStreamStage } from '@/types';
export type { ArtifactType, ArtifactStatus } from '@logosai/shared/reading';

export interface Artifact extends ReadingArtifact {
  thinking?: string;
  stage?: AnalysisStreamStage;
}

export interface NoteArtifact extends Artifact {
  type: 'note';
  status: 'draft' | 'complete';
}

export interface ArtifactTask {
  requestId: string;
  anchorId: string;
  artifactId: string;
  status: ArtifactStatus;
  traceId?: string;
}

export interface ArtifactStorageState {
  artifactsByAnchorId: Record<string, Artifact[]>;
  tasksByRequestId: Record<string, ArtifactTask>;
}
