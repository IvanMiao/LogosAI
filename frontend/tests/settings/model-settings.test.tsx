import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserSettingsProvider } from '@/features/user-settings';
import { SettingsPage, useSettingsPage } from '@/pages/settings';

function SettingsHarness() {
  const settings = useSettingsPage();
  return <SettingsPage settings={settings} />;
}

const scrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
afterEach(() => {
  vi.unstubAllGlobals();
  if (scrollIntoView) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scrollIntoView);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

describe('model settings', () => {
  it.each([
    ['gemini-4-carbon', 'Gemini 4 Carbon'],
    ['gemini-4-neon', 'Gemini 4 Neon'],
  ])('selects, saves, and reloads %s using its API model ID', async (modelId, displayName) => {
    // JSDOM does not implement the browser scrolling API used by Radix Select.
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    let model = 'gemini-2.5-flash';
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PUT') model = JSON.parse(init.body as string).model;
      return Response.json({
        settings: { model, hasApiKey: true, apiKeyHint: '•••• test', updatedAt: null },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    const view = render(<UserSettingsProvider><SettingsHarness /></UserSettingsProvider>);
    await screen.findByRole('button', { name: 'Save settings' });
    const select = screen.getByRole('combobox', { name: 'Model' });
    select.focus();
    await user.keyboard(' ');
    await user.click(await screen.findByRole('option', { name: displayName }));
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Settings saved.');
    expect(fetchMock).toHaveBeenCalledWith('/api/account/settings', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ model: modelId }),
    }));
    view.unmount();
    render(<UserSettingsProvider><SettingsHarness /></UserSettingsProvider>);
    await screen.findByRole('button', { name: 'Save settings' });
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(displayName);
  });
});

const settingsResponse = () => Response.json({
  settings: { model: 'gemini-2.5-flash', hasApiKey: true, apiKeyHint: 'test', updatedAt: null },
});

it('clears the success message if the next operation fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(settingsResponse())
    .mockResolvedValueOnce(settingsResponse()).mockRejectedValueOnce(new Error('Cannot remove')));
  const { result } = renderHook(useSettingsPage, { wrapper: UserSettingsProvider });
  await waitFor(() => expect(result.current.hasApiKey).toBe(true));
  await act(() => result.current.saveSettings());
  expect(result.current.saveSuccess).toBe(true);
  await act(() => result.current.clearApiKey());
  expect(result.current.error).toBe('Cannot remove');
  expect(result.current.saveSuccess).toBe(false);
});

it('serializes competing settings actions even in the same event', async () => {
  const fetchMock = vi.fn().mockResolvedValueOnce(settingsResponse()).mockResolvedValueOnce(settingsResponse());
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(useSettingsPage, { wrapper: UserSettingsProvider });
  await waitFor(() => expect(result.current.hasApiKey).toBe(true));
  await act(async () => {
    await Promise.all([result.current.saveSettings(), result.current.clearApiKey()]);
  });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(result.current.saveSuccess).toBe(true);
});
