import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';

afterEach(() => {
  vi.unstubAllEnvs();
  history.replaceState(null, '', '/');
});

describe('public legal pages', () => {
  it('opens the AI disclosure directly without a session and falls back to feedback for invalid email', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'not-an-address');
    history.replaceState(null, '', '/privacy#ai-processing');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
    expect(document.title).toBe('Privacy Policy | LogosAI');
    expect(screen.getByRole('heading', { name: 'AI processing' })).toHaveAttribute('id', 'ai-processing');
    expect(screen.getByText(/Gemini receives the full source text/)).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'our feedback form' })[0]).toHaveAttribute(
      'href', 'https://tally.so/r/68E7VP?source=legal',
    );
  });

  it('uses the public email when configured', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'contact@example.org');
    history.replaceState(null, '', '/terms');
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Terms of Use' })).toBeVisible();
    expect(document.title).toBe('Terms of Use | LogosAI');
    expect(screen.getByRole('link', { name: 'contact@example.org' })).toHaveAttribute('href', 'mailto:contact@example.org');
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
  });
});
