# LogosAI Operations

The Cloudflare Worker (`cloudflare/`) is the canonical origin (`https://logosai.ymiao.dev`),
serving the React SPA via Worker Assets, owning Better Auth + D1, and proxying AI
requests to FastAPI on Fly.io (`fly.toml`).

## Local Worker Setup

```bash
cd cloudflare
npm ci
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Populate `.dev.vars` (gitignored) before running:
- `BETTER_AUTH_SECRET`: >= 32 random bytes
- `CREDENTIALS_ENCRYPTION_KEY`: exactly 32 random bytes, base64 encoded
- `GATEWAY_SHARED_SECRET`: must match local FastAPI `LOGOSAI_GATEWAY_SECRET`

Leave Google/GitHub OAuth vars empty locally; `/api/public/auth-config` hides
unconfigured providers automatically.

## Production Resources

- Worker: `logosai-cloud` (`workers_dev: false` in `cloudflare/wrangler.jsonc`)
- Canonical URL: `https://logosai.ymiao.dev`
- D1 database: `logosai-users` (`b5d33fc3-5c6c-4646-a27f-5fe826eab5fd`, jurisdiction EU / EEUR)
- Fly.io AI service: `logosai` (region `cdg`, `backend/Dockerfile`)

## Deploy

Apply committed D1 migrations before a schema-dependent Worker deploy (`npm run deploy`
builds `../frontend` and uploads `dist/` as Worker Assets):

```bash
cd cloudflare
npm run check
npm run test:db:migrations
npm run db:migrate:remote
npm run deploy
```

Deploy FastAPI on Fly.io via `flyctl deploy` from repo root.

## Secrets

Set Worker secrets through Wrangler (never commit values to `wrangler.jsonc`):

```bash
openssl rand -base64 48 | npx wrangler secret put BETTER_AUTH_SECRET
openssl rand -base64 32 | npx wrangler secret put CREDENTIALS_ENCRYPTION_KEY
npx wrangler secret put GATEWAY_SHARED_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

`GATEWAY_SHARED_SECRET` (Worker) and `LOGOSAI_GATEWAY_SECRET` (Fly.io) must match
so direct requests to Fly fail before touching any Gemini key.

Optional Sentry monitoring secrets: `SENTRY_DSN`, `SENTRY_ENVIRONMENT` (default
`production`), `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE` (`0`–`1`, default `0.1`
prod / `1.0` dev). PII, bodies, cookies, query strings, and breadcrumbs stay scrubbed.

## OAuth Callbacks

Use `https://logosai.ymiao.dev` as homepage URL and these exact callback URLs:
- Google: `https://logosai.ymiao.dev/api/auth/callback/google`
- GitHub: `https://logosai.ymiao.dev/api/auth/callback/github`

## D1 Migration Verification

Run `npm run test:db:migrations` inside `cloudflare/` (uses local disposable D1
databases, no credentials required) to verify fresh install, upgrades from `0001`,
`0003`, and `origin/main` (override with `-- --base-ref <commit>`), repeat-apply,
and rollback. Local checks do not replace a staging/remote check before production.
