import { expect, it } from 'vitest';
import { cn } from '@/utils/class-name';

it('allows flat and compact variants to override hard shadows without removing hover states', () => {
  expect(cn('shadow-hard', 'shadow-none')).toBe('shadow-none');
  expect(cn('shadow-hard-lg hover:shadow-hard', 'shadow-hard-sm')).toBe('hover:shadow-hard shadow-hard-sm');
});
