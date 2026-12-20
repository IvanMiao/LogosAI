import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Eye } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';

afterEach(cleanup);

describe('IconButton', () => {
  it('keeps icons named and prevents accidental submission or disabled actions', async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    const submit = vi.fn();
    render(
      <form onSubmit={submit}>
        <IconButton aria-label="Show password" onClick={action}><Eye /></IconButton>
        <IconButton aria-label="Unavailable" disabled onClick={action}><Eye /></IconButton>
      </form>,
    );
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    await user.click(screen.getByRole('button', { name: 'Unavailable' }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(submit).not.toHaveBeenCalled();
  });
});
