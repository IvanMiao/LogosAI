import { expect, it } from 'vitest';
import { createApp } from '../src/app';

it('reports Worker liveness without credentials or database bindings', async () => {
  const response = await createApp().request('/api/health');

  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toEqual({ status: 'ok' });
});
