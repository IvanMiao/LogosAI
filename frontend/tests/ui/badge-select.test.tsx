import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const scrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');

afterEach(() => {
  if (scrollIntoView) {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scrollIntoView);
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  }
});

describe('Badge primitive', () => {
  it.each([
    ['default', 'bg-primary'],
    ['secondary', 'bg-secondary'],
    ['success', 'bg-success'],
    ['warning', 'bg-accent'],
    ['destructive', 'bg-destructive'],
    ['outline', 'bg-background'],
  ] as const)('keeps a crisp 2px border and hard shadow on %s variant without static hover styles', (variant, bgClass) => {
    render(<Badge variant={variant}>Status</Badge>);
    const badge = screen.getByText('Status');

    expect(badge).toHaveClass('border-2', 'border-border', 'shadow-hard-sm', bgClass);
    expect(badge.className).not.toContain('border-transparent');
    expect(badge.className).not.toContain('hover:');
  });

  it('renders flat metadata badges without hard shadow', () => {
    render(<Badge variant="flat">Document</Badge>);
    const badge = screen.getByText('Document');

    expect(badge).toHaveClass('border', 'border-border', 'shadow-none', 'uppercase');
    expect(badge.className).not.toContain('shadow-hard');
  });
});

describe('Select primitive', () => {
  it('uses design-system tokens on trigger and items and ignores disabled options', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    const onValueChange = vi.fn();
    const user = userEvent.setup();

    render(
      <Select value="alpha" onValueChange={onValueChange}>
        <SelectTrigger aria-label="Choice">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="alpha">Alpha</SelectItem>
          <SelectItem value="beta">Beta</SelectItem>
          <SelectItem value="gamma" disabled>Gamma</SelectItem>
        </SelectContent>
      </Select>,
    );

    const trigger = screen.getByRole('combobox', { name: 'Choice' });
    expect(trigger).toHaveClass('h-11', 'bg-input', 'border-2', 'border-border', 'shadow-hard-sm');

    trigger.focus();
    await user.keyboard(' ');

    const betaOption = await screen.findByRole('option', { name: 'Beta' });
    expect(betaOption).toHaveClass('focus:bg-accent', 'focus:border-border');
    expect(betaOption.className).not.toContain('slate');
    expect(betaOption.className).not.toContain('rounded-sm');

    const gammaOption = screen.getByRole('option', { name: 'Gamma' });
    expect(gammaOption).toHaveAttribute('data-disabled');
    await user.click(gammaOption);
    expect(onValueChange).not.toHaveBeenCalled();

    await user.click(betaOption);
    expect(onValueChange).toHaveBeenCalledWith('beta');
  });
});

describe('DropdownMenu primitive', () => {
  it('aligns focused menu items with accent tokens', async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger type="button">Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Settings</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const item = await screen.findByRole('menuitem', { name: 'Settings' });
    expect(item).toHaveClass('focus:bg-accent', 'focus:text-accent-foreground');
  });
});
