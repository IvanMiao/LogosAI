import { act, useCallback, useState } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createEmptyArtifactStorage,
  type ArtifactStorageState,
} from '@/features/artifacts';
import { useArtifactTasks } from '@/pages/workspace/useArtifactTasks';

function useArtifactTaskHarness() {
  const [artifactStorage, setArtifactStorage] = useState<ArtifactStorageState>(
    createEmptyArtifactStorage,
  );
  const updateArtifacts = useCallback((
    updater: (current: ArtifactStorageState) => ArtifactStorageState,
  ) => {
    setArtifactStorage((current) => updater(current));
  }, []);
  const tasks = useArtifactTasks({ artifactStorage, updateArtifacts });
  return { artifactStorage, ...tasks };
}

function getOnlyArtifact(storage: ArtifactStorageState) {
  return Object.values(storage.artifactsByAnchorId).flat()[0];
}

const TASK_SOURCE = {
  documentId: 'document-1',
  anchorId: 'anchor-1',
  title: 'Explanation',
  type: 'explanation' as const,
};

describe('artifact task lifecycle', () => {
  it('appends thinking and clears it with content on restart', async () => {
    const { result } = renderHook(useArtifactTaskHarness);
    let restart!: () => void;
    let finish!: () => void;
    let task: Promise<void>;
    act(() => {
      task = result.current.runArtifactTask({
        ...TASK_SOURCE,
        execute: ({ onThinking, onChunk, onRestart }) => new Promise((resolve) => {
          onThinking('Discarded thought');
          onChunk('Discarded output');
          restart = () => {
            onRestart();
            onThinking('New ');
            onThinking('thought');
          };
          finish = () => resolve({ content: 'Final' });
        }),
      });
    });

    expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({
      content: 'Discarded output', thinking: 'Discarded thought', status: 'running',
    });
    act(restart);
    expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({
      content: '', thinking: 'New thought', status: 'running',
    });
    await act(async () => {
      finish();
      await task;
    });
    expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({
      content: 'Final', thinking: 'New thought', status: 'complete',
    });
  });

  it('keeps metadata and reaches complete through the shared lifecycle', async () => {
    const { result } = renderHook(useArtifactTaskHarness);

    await act(async () => {
      await result.current.runArtifactTask({
        ...TASK_SOURCE,
        requestIdPrefix: 'pending',
        execute: async ({ onChunk, onMetadata }) => {
          onMetadata({ requestId: 'request-server', traceId: 'trace-server' });
          onChunk('Partial output');
          return { content: 'Final output' };
        },
      });
    });

    expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({
      content: 'Final output',
      requestId: 'request-server',
      traceId: 'trace-server',
      status: 'complete',
    });
  });

  it('records a transport failure without completing the artifact', async () => {
    const { result } = renderHook(useArtifactTaskHarness);

    await act(async () => {
      await result.current.runArtifactTask({
        ...TASK_SOURCE,
        execute: async ({ onStage }) => {
          onStage('interpret');
          throw new Error('Network unavailable');
        },
      });
    });

    expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({
      status: 'failed',
      errorMessage: 'Network unavailable',
      stage: undefined,
    });
  });

  it('starts a fresh task when a failed artifact is retried', async () => {
    const { result } = renderHook(useArtifactTaskHarness);

    await act(async () => {
      await result.current.runArtifactTask({
        ...TASK_SOURCE,
        execute: async () => {
          throw new Error('First attempt failed');
        },
      });
      await result.current.runArtifactTask({
        ...TASK_SOURCE,
        execute: async () => ({ content: 'Retry succeeded' }),
      });
    });

    const artifacts = result.current.artifactStorage.artifactsByAnchorId['anchor-1'];
    expect(artifacts).toHaveLength(2);
    expect(artifacts[0]).toMatchObject({
      content: 'Retry succeeded',
      status: 'complete',
    });
    expect(artifacts[1]).toMatchObject({
      status: 'failed',
      errorMessage: 'First attempt failed',
    });
  });

  it('marks an aborted task as stopped and keeps partial content', async () => {
    const { result } = renderHook(useArtifactTaskHarness);
    let taskPromise: Promise<void>;

    act(() => {
      taskPromise = result.current.runArtifactTask({
        ...TASK_SOURCE,
        execute: ({ signal, onChunk, onStage }) => new Promise((_, reject) => {
          onStage('interpret');
          onChunk('Partial output');
          signal.addEventListener('abort', () => {
            reject(new DOMException('Cancelled', 'AbortError'));
          });
        }),
      });
    });

    await waitFor(() => {
      expect(getOnlyArtifact(result.current.artifactStorage)?.status).toBe('running');
    });
    act(() => {
      const artifact = getOnlyArtifact(result.current.artifactStorage);
      if (artifact) {
        result.current.stopArtifact(artifact);
      }
    });
    await act(async () => {
      await taskPromise;
    });

    expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({
      content: 'Partial output',
      status: 'stopped',
      stage: undefined,
    });
  });

});

it('cancels the request on unmount and ignores late writes', async () => {
  const updateArtifacts = vi.fn();
  const { result, unmount } = renderHook(() => useArtifactTasks({
    artifactStorage: createEmptyArtifactStorage(), updateArtifacts,
  }));
  let finish!: () => void;
  let signal!: AbortSignal;
  const task = result.current.runArtifactTask({
    ...TASK_SOURCE,
    execute: context => new Promise(resolve => {
      signal = context.signal;
      context.onMetadata({ requestId: 'server' });
      finish = () => {
        context.onChunk('late');
        resolve({ content: 'late' });
      };
    }),
  });
  unmount();
  updateArtifacts.mockClear();
  finish();
  await task;
  expect(signal.aborted).toBe(true);
  expect(updateArtifacts).not.toHaveBeenCalled();
});

it('keeps stopped output when a transport ignores cancellation', async () => {
  const { result } = renderHook(useArtifactTaskHarness);
  let finish!: () => void;
  let task!: Promise<void>;
  act(() => {
    task = result.current.runArtifactTask({
      ...TASK_SOURCE,
      execute: context => new Promise(resolve => {
        context.onChunk('partial');
        finish = () => {
          context.onRestart();
          resolve({ content: 'late' });
        };
      }),
    });
  });
  act(() => result.current.stopArtifact(getOnlyArtifact(result.current.artifactStorage)));
  await act(async () => { finish(); await task; });
  expect(getOnlyArtifact(result.current.artifactStorage)).toMatchObject({ status: 'stopped', content: 'partial' });
});
