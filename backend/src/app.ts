import { readiness } from './http/readiness';
import { Hono } from 'hono';
import { accountRoutes } from './account/account-routes';
import { createAuth } from './auth/auth';
import { requireAuthenticatedUser } from './auth/require-auth';
import type { CloudflareApp } from './env';
import { analyzeDocument, runAnchor } from './ai/ai-routes';
import { serveStaticAssets } from './http/static-assets';
import { handleApiError } from './http/error-response';
import { readingRoutes } from './reading/reading-routes';
import { workspaceRoutes } from './workspace/workspace-routes';

export function createApp(): Hono<CloudflareApp> {
  const app = new Hono<CloudflareApp>();

  app.get('/api/ready', readiness);

  app.get('/api/health', (context) => context.json({ status: 'ok' }, 200, {
    'Cache-Control': 'no-store',
  }));

  app.get('/api/public/auth-config', (context) => context.json({
    emailPassword: true,
    google: Boolean(
      context.env.GOOGLE_CLIENT_ID && context.env.GOOGLE_CLIENT_SECRET,
    ),
    github: Boolean(
      context.env.GITHUB_CLIENT_ID && context.env.GITHUB_CLIENT_SECRET,
    ),
  }));

  app.all('/api/auth/*', (context) => (
    createAuth(context.env).handler(context.req.raw)
  ));

  app.use('/api/account/*', requireAuthenticatedUser);
  app.use('/api/workspace/*', requireAuthenticatedUser);
  app.use('/api/reading-sessions/*', requireAuthenticatedUser);
  app.route('/api/account', accountRoutes);
  app.route('/api/workspace', workspaceRoutes);
  app.route('/api/reading-sessions', readingRoutes);

  app.post('/api/analyze/stream', requireAuthenticatedUser, analyzeDocument);
  app.post('/api/anchors/run', requireAuthenticatedUser, runAnchor);

  app.notFound((context) => {
    if (context.req.path.startsWith('/api/')) {
      return context.json(
        { code: 'NOT_FOUND', message: 'API route not found.' },
        404,
      );
    }
    return serveStaticAssets(context);
  });
  app.onError(handleApiError);
  return app;
}
