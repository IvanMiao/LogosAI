import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

describe('Dialog primitive', () => {
  it('uses the card surface, unified 44px square close control, and ruled footer', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();

    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reading appearance</DialogTitle>
            <DialogDescription>Adjust fonts and text layout.</DialogDescription>
          </DialogHeader>
          <DialogFooter data-testid="dialog-footer">
            <Button type="button" variant="outline">Cancel</Button>
            <Button type="button">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Reading appearance' });
    expect(dialog).toHaveClass('bg-card', 'text-card-foreground', 'shadow-hard');
    expect(dialog.className).not.toContain('bg-background');

    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(closeButton).toHaveClass('size-11');
    expect(closeButton.className).not.toContain('rounded-sm');

    const footer = screen.getByTestId('dialog-footer');
    expect(footer).toHaveClass('border-t', 'pt-4');

    await user.click(closeButton);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
