import { useCallback, useEffect, useRef } from 'react';
import {
  appendArtifactContent,
  createStreamingArtifact,
  prependArtifact,
  updateArtifact,
  type Artifact,
  type ArtifactStorageState,
} from '@/features/artifacts';
import { createClientId } from '@/utils/create-client-id';
import type { AnalysisStreamStage } from '@/types';

interface ArtifactTaskMetadata {
  requestId: string;
  traceId?: string;
}

interface ArtifactTaskResult {
  content: string;
  requestId?: string;
  traceId?: string;
}

interface ArtifactTaskContext {
  signal: AbortSignal;
  onChunk: (chunk: string) => void;
  onThinking: (delta: string) => void;
  onMetadata: (metadata: ArtifactTaskMetadata) => void;
  onStage: (stage: AnalysisStreamStage) => void;
  onRestart: () => void;
}

interface RunArtifactTaskInput {
  documentId: string;
  anchorId: string;
  title: string;
  type?: Artifact['type'];
  requestIdPrefix?: 'pending' | 'request';
  execute: (context: ArtifactTaskContext) => Promise<ArtifactTaskResult>;
}

type ArtifactStorageUpdater = (
  updater: (current: ArtifactStorageState) => ArtifactStorageState,
) => void;

interface UseArtifactTasksInput {
  artifactStorage: ArtifactStorageState;
  updateArtifacts: ArtifactStorageUpdater;
}

interface ArtifactTasks {
  runArtifactTask: (input: RunArtifactTaskInput) => Promise<void>;
  stopArtifact: (artifact: Artifact) => void;
  abortTasksFor: (
    matchesTask: (artifactId: string, anchorId: string) => boolean,
  ) => void;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

type RunningTasks = Record<string, AbortController>;

function clearRunningController(
  tasks: RunningTasks,
  controller: AbortController,
): void {
  for (const [requestId, runningController] of Object.entries(tasks)) {
    if (runningController === controller) {
      delete tasks[requestId];
    }
  }
}

function createTaskContext(
  artifactId: string,
  controller: AbortController,
  tasks: RunningTasks,
  update: ArtifactStorageUpdater,
): ArtifactTaskContext {
  function patch(changes: (item: Artifact) => Partial<Artifact>) {
    update((current) => updateArtifact(current, artifactId, (item) => ({
      ...item,
      ...changes(item),
      updatedAt: new Date().toISOString(),
    })));
  }

  return {
    signal: controller.signal,
    onThinking: (delta) => patch((item) => ({ thinking: (item.thinking ?? '') + delta })),
    onChunk: (chunk) => update((current) => appendArtifactContent(current, artifactId, chunk)),
    onMetadata: ({ requestId, traceId }) => {
      if (controller.signal.aborted) return;
      tasks[requestId] = controller;
      patch(() => ({ requestId, traceId }));
    },
    onRestart: () => patch(() => ({ content: '', thinking: '' })),
    onStage: (stage) => patch(() => ({ stage })),
  };
}

async function executeTask(
  { documentId, anchorId, title, type = 'close_read', requestIdPrefix = 'request', execute }: RunArtifactTaskInput,
  tasks: RunningTasks,
  update: ArtifactStorageUpdater,
): Promise<void> {
  const requestId = createClientId(requestIdPrefix);
  const artifact = createStreamingArtifact({ documentId, anchorId, title, requestId, type });
  const controller = new AbortController();
  tasks[requestId] = controller;

  const isCurrent = () => tasks[requestId] === controller;
  const deliver: ArtifactStorageUpdater = (change) => {
    if (isCurrent() && !controller.signal.aborted) update(change);
  };
  const stop = () => {
    if (!isCurrent()) return;
    clearRunningController(tasks, controller);
    update(current => updateArtifact(current, artifact.id, item => ({
      ...item, status: 'stopped', stage: undefined, updatedAt: new Date().toISOString(),
    })));
  };
  controller.signal.addEventListener('abort', stop, { once: true });
  try {
    update((current) => prependArtifact(current, artifact));
    const result = await execute(createTaskContext(artifact.id, controller, tasks, deliver));
    deliver((current) => updateArtifact(current, artifact.id, (item) => ({
      ...item,
      content: result.content,
      requestId: result.requestId ?? item.requestId,
      traceId: result.traceId ?? item.traceId,
      status: 'complete',
      stage: undefined,
      updatedAt: new Date().toISOString(),
    })));
  } catch (error) {
    const aborted = isAbortError(error);
    const message = error instanceof Error ? error.message : String(error);
    deliver((current) => updateArtifact(current, artifact.id, (item) => ({
      ...item,
      status: aborted ? 'stopped' : 'failed',
      stage: undefined,
      errorMessage: aborted ? undefined : message,
      updatedAt: new Date().toISOString(),
    })));
  } finally {
    controller.signal.removeEventListener('abort', stop);
    clearRunningController(tasks, controller);
  }
}

export function useArtifactTasks({
  artifactStorage,
  updateArtifacts,
}: UseArtifactTasksInput): ArtifactTasks {
  const runningTasksRef = useRef<RunningTasks>({});
  useEffect(() => {
    const tasks = runningTasksRef.current;
    return () => {
      const controllers = new Set(Object.values(tasks));
      for (const key of Object.keys(tasks)) delete tasks[key];
      for (const controller of controllers) controller.abort();
    };
  }, []);
  const runArtifactTask = useCallback((input: RunArtifactTaskInput) => (
    executeTask(input, runningTasksRef.current, updateArtifacts)
  ), [updateArtifacts]);

  const stopArtifact = useCallback((artifact: Artifact) => {
    if (artifact.requestId) {
      runningTasksRef.current[artifact.requestId]?.abort();
    }
  }, []);

  const abortTasksFor = useCallback((
    matchesTask: (artifactId: string, anchorId: string) => boolean,
  ) => {
    for (const task of Object.values(artifactStorage.tasksByRequestId)) {
      if (matchesTask(task.artifactId, task.anchorId)) {
        runningTasksRef.current[task.requestId]?.abort();
      }
    }
  }, [artifactStorage.tasksByRequestId]);

  return {
    runArtifactTask,
    stopArtifact,
    abortTasksFor,
  };
}
