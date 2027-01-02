import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { AuthPage } from '@/pages/auth/AuthPage';

const { email, social, refreshSession } = vi.hoisted(() => ({
  email: vi.fn(), social: vi.fn(), refreshSession: vi.fn(),
}));

vi.mock('@/features/auth', () => ({
  authClient: { signIn: { email, social }, signUp: { email } },
  useAuth: () => ({ status: 'anonymous', refreshSession }),
}));
vi.mock('@/client-api/auth-config-api', () => ({
  getAuthProviderConfig: async () => ({ google: true, github: true, emailPassword: true }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  render(<MemoryRouter initialEntries={['/login?next=/app/new']}>
    <Routes>
      <Route path="/login" element={<AuthPage mode="sign-in" />} />
      <Route path="/register" element={<AuthPage mode="sign-up" />} />
      <Route path="/app/new" element={<p>New reading</p>} />
    </Routes>
  </MemoryRouter>);
});

function fillCredentials() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'reader@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'test-password' } });
  return screen.getByRole('button', { name: 'Sign in' });
}

it('blocks email submission during OAuth and permits retry after failure', async () => {
  const user = userEvent.setup();
  let fail!: () => void;
  social.mockImplementation(() => new Promise(resolve => { fail = () => resolve({ error: {} }); }));
  const submit = fillCredentials();
  await user.click(await screen.findByRole('button', { name: 'Continue with Google' }));
  fireEvent.submit(submit.closest('form')!);
  expect(email).not.toHaveBeenCalled();
  await act(async () => fail());
  expect(screen.getByRole('alert')).toHaveTextContent('Unable to sign in with Google');
  email.mockResolvedValue({ error: null });
  await user.click(submit);
  expect(await screen.findByText('New reading')).toBeInTheDocument();
});

it('keeps social sign-in locked until email session refresh finishes', async () => {
  const user = userEvent.setup();
  let finish!: () => void;
  email.mockResolvedValue({ error: null });
  refreshSession.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  await user.click(fillCredentials());
  await user.click(await screen.findByRole('button', { name: 'Continue with GitHub' }));
  expect(social).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(await screen.findByText('New reading')).toBeInTheDocument();
});

it('ignores a late email response after switching to registration', async () => {
  const user = userEvent.setup();
  let finish!: () => void;
  email.mockImplementation(() => new Promise(resolve => { finish = () => resolve({ error: null }); }));
  await user.click(fillCredentials());
  await user.click(screen.getByRole('link', { name: 'Create an account' }));
  await act(async () => finish());
  expect(refreshSession).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
});
