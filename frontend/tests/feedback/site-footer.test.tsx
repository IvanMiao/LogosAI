import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, beforeEach } from 'vitest';
import { AuthContext } from '@/features/auth/auth-context';
import { writeStoredDocument } from '@/features/reading/reading-storage';
import { LandingPage } from '@/pages/landing';
import { WorkspacePage } from '@/pages/workspace';

const anonymousAuth = {
  user: null,
  status: 'anonymous' as const,
  refreshSession: async () => undefined,
  signOut: async () => undefined,
};

describe('Share feedback footer', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('opens the landing survey link in a new tab at the bottom of the page', () => {
    render(
      <MemoryRouter>
        <AuthContext.Provider value={anonymousAuth}>
          <LandingPage />
        </AuthContext.Provider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    const link = screen.getByRole('link', { name: 'Share feedback' });
    expect(link).toHaveAttribute('href', 'https://tally.so/r/68E7VP?source=landing');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('keeps the workspace survey link below the import surface', () => {
    render(
      <MemoryRouter>
        <WorkspacePage userId="test-user" hasApiKey={false} model="gemini-2.5-flash" />
      </MemoryRouter>,
    );

    const main = screen.getByRole('main');
    const feedback = screen.getByRole('link', { name: 'Share feedback' });
    expect(main).toContainElement(feedback);
    expect(screen.queryByRole('link', { name: 'Privacy' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Terms' })).not.toBeInTheDocument();
    expect(feedback).toHaveAttribute('href', 'https://tally.so/r/68E7VP?source=workspace');
  });

  it('hides the survey while a document is open for reading or analysis', () => {
    writeStoredDocument({
      id: 'document-1',
      title: 'Workspace document',
      text: 'A calm reading surface.',
      sourceType: 'paste',
      createdAt: '2026-07-13T00:00:00.000Z',
      updatedAt: '2026-07-13T00:00:00.000Z',
    }, 'test-user');

    render(
      <MemoryRouter>
        <WorkspacePage userId="test-user" hasApiKey={false} model="gemini-2.5-flash" />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: 'Share feedback' })).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });
});
