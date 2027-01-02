import { useEffect, useRef, useState } from 'react';
import { useUserSettings } from '@/features/user-settings';
import type { AnalysisModel } from '@/types';

export const MISSING_API_KEY_ERROR = 'Enter your Gemini API key to continue.';

export interface UseSettingsPageReturn {
  apiKey: string;
  setApiKey: (key: string) => void;
  apiKeyHint: string | null;
  model: AnalysisModel;
  setModel: (model: AnalysisModel) => void;
  hasApiKey: boolean;
  isLoading: boolean;
  isSaving: boolean;
  isClearing: boolean;
  saveSuccess: boolean;
  error: string;
  saveSettings: () => Promise<void>;
  clearApiKey: () => Promise<void>;
}

type SettingsOperation =
  | { status: 'idle' | 'saving' | 'saved' | 'clearing' }
  | { status: 'failed'; message: string };

function useSettingsOperation() {
  const [operation, setOperation] = useState<SettingsOperation>({ status: 'idle' });
  const busy = useRef(false);

  useEffect(() => {
    if (operation.status !== 'saved') return;
    const timeoutId = window.setTimeout(() => setOperation({ status: 'idle' }), 5000);
    return () => window.clearTimeout(timeoutId);
  }, [operation]);

  async function run(status: 'saving' | 'clearing', action: () => Promise<void>) {
    if (busy.current) return;
    busy.current = true;
    setOperation({ status });
    try {
      await action();
      setOperation({ status: status === 'saving' ? 'saved' : 'idle' });
    } catch (error) {
      const fallback = status === 'saving'
        ? 'Unable to save settings. Try again.'
        : 'Unable to remove the API key. Try again.';
      setOperation({ status: 'failed', message: error instanceof Error ? error.message : fallback });
    } finally {
      busy.current = false;
    }
  }

  return { operation, run };
}

export function useSettingsPage(): UseSettingsPageReturn {
  const userSettings = useUserSettings();
  const [apiKey, setApiKey] = useState('');
  const [selectedModel, setSelectedModel] = useState<AnalysisModel | null>(null);
  const { operation, run } = useSettingsOperation();
  const model = selectedModel ?? userSettings.model;

  const saveSettings = () => run('saving', async () => {
    if (!userSettings.hasApiKey && !apiKey.trim()) throw new Error(MISSING_API_KEY_ERROR);
    await userSettings.save({
      model,
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
    });
    setApiKey(current => current === apiKey ? '' : current);
    setSelectedModel(current => current === selectedModel ? null : current);
  });

  const clearApiKey = () => run('clearing', async () => {
    await userSettings.clearApiKey();
    setApiKey(current => current === apiKey ? '' : current);
  });

  return {
    apiKey,
    setApiKey,
    apiKeyHint: userSettings.apiKeyHint,
    model,
    setModel: setSelectedModel,
    hasApiKey: userSettings.hasApiKey,
    isLoading: userSettings.status === 'loading',
    isSaving: operation.status === 'saving',
    isClearing: operation.status === 'clearing',
    saveSuccess: operation.status === 'saved',
    error: operation.status === 'failed' ? operation.message : userSettings.error,
    saveSettings,
    clearApiKey,
  };
}
