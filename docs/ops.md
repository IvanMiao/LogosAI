# LogosAI Operations

The Cloudflare Worker (`backend/`) is the canonical origin (`https://logosai.ymiao.dev`),
serving the React SPA via Worker Assets, owning Better Auth + D1, and streaming
Gemini responses directly. Use Node 22.13+ (22.x) or 24+ for local development.

## Local Worker Setup

```bash
npm ci
npm run build
cd backend
cp -n .dev.vars.example .dev.vars
# Set the secrets below before starting Wrangler.
npm run db:migrate:local
npm run dev
```

Populate `.dev.vars` (gitignored) before running:
- `BETTER_AUTH_SECRET`: >= 32 random bytes
- `CREDENTIALS_ENCRYPTION_KEY`: exactly 32 random bytes, base64 encoded

Run `npm run dev -w frontend` from the repository root in another terminal
for hot reload. Go to `http://localhost:5173`, sign up, and save a Gemini key
in Settings. The app ignores root `.env` keys. Retain the encryption key when
reusing an existing local D1 database.

Leave Google/GitHub OAuth vars empty locally; `/api/public/auth-config` hides
unconfigured providers automatically.

## Production Resources

- Worker: `logosai-cloud` (`workers_dev: false` in `backend/wrangler.jsonc`)
- Canonical URL: `https://logosai.ymiao.dev`
- D1 database: `logosai-users` (`b5d33fc3-5c6c-4646-a27f-5fe826eab5fd`, jurisdiction EU / EEUR)

## Deploy

Open feature PRs against `dev`. Release with a merge commit from `dev` into
`main`. Both branches require the `frontend` and `backend` checks. The `backend`
job includes Worker tests and conditional local D1 checks. New commits
cancel older runs of the same PR. Changes confined to docs/, README.md
and AGENTS.md keep both check names but skip installs and workspace checks.
Push checks remain enabled because dev permits merges without updating
the PR branch first. Reproduce the jobs with `npm run check:frontend` and
`npm run check:backend` from the root, plus `npm run check:db` for migrations. PRs into `main`
also require `release-source`. After CI passes on the pushed commit, the production job checks first-parent
changes since the last successful main push run. Changes to `frontend/`,
`backend/`, `packages/shared/`, the root manifests or base tsconfig deploy the Worker and assets together.
A missing baseline triggers a deploy. CI verifies the homepage and
`/api/health`. A challenge on either is reported as unverified and still
requires an external check. The separate `GET /api/ready` probe must always
pass. It checks the deployed SHA, matching HTML from Assets and a read of
the D1 reading schema. CI generates a random bearer token per deploy and
only its SHA-256 digest is bound to the Worker. Manual builds without these
bindings return 404 on this path. If Cloudflare challenges the probe, review
the triggering rule and exclude only GET on this exact host and path from
that challenge. Never disable site-wide protections. A failed probe fails
the job after deployment without rollback. Re-run the latest deploy job
after correcting the cause.
Only main may use the production environment. Store `CLOUDFLARE_ACCOUNT_ID`
and `CLOUDFLARE_API_TOKEN` (omit D1 Write) there.

CI never applies remote migrations. A changed migration tree blocks
deployment across subsequent pushes. Review the SQL and recovery plan,
verify local migration tests, and use a clean checkout of the exact latest
main SHA. Apply backward-compatible migrations manually with local admin
credentials. Verify the schema and pending list before recording approval.

```bash
(cd backend && npm run db:migrate:remote)
(cd backend && npx wrangler d1 migrations list logosai-users --remote)
# Only after verification
gh variable set D1_MIGRATIONS_TREE -e production -b "$(git rev-parse HEAD:backend/migrations)"
```

Re-run failed jobs on the latest main CI run. Revert faulty code through dev and release again, retaining
applied migrations. Repair schema issues with a reviewed forward migration.

### Manual deployment

Apply committed D1 migrations before a schema-dependent Worker deploy (`npm run deploy`
builds `../frontend` and uploads `dist/` as Worker Assets):

```bash
cd backend
npm run check
npm run test:db:migrations
npm run db:migrate:remote
npm run deploy
```

### Worker AI cutover

- Run `npm run check` in `backend/`. The workerd test uses disposable D1,
  a fake user key and an intercepted provider. It does not evaluate model quality.
- Before release, test the candidate with a valid test-account key and synthetic
  text. Verify selection Explain, Translate and Vocabulary, plus a two-paragraph
  Close Reading. Check thought separation, chunks before completion, matching
  IDs, aligned blocks, cancellation, quota errors and retry. Exercise a long
  thinking run on the intended Workers plan. Compare first-token time, CPU,
  stream completion and reading quality with the previous release.
- Verify model access for both new and existing Google projects. Google documents
  [redirected model IDs and access limits on Flash Lite](https://ai.google.dev/gemini-api/docs/deprecations).
  Check the detector as well as the model selected in Settings.
- For `0007`, verify the user settings row count and key presence before and
  after migration without dumping credentials. Existing IDs and ciphertext
  remain unchanged. Keep the existing encryption key.
- Keep the previous Worker version, Fly service and matching gateway secrets
  available for rollback. Revert the AI cutover through dev and release from
  dev to main if streams fail. Retain migration `0007` and the existing model
  IDs during rollback. After validation and the rollback window, retire the
  Fly service separately and revoke its deploy token and both gateway secrets.

## Secrets

Set Worker secrets through Wrangler (never commit values to `wrangler.jsonc`):

```bash
openssl rand -base64 48 | npx wrangler secret put BETTER_AUTH_SECRET
openssl rand -base64 32 | npx wrangler secret put CREDENTIALS_ENCRYPTION_KEY
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

Optional Sentry monitoring secrets: `SENTRY_DSN`, `SENTRY_ENVIRONMENT` (default
`production`), `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE` (`0`–`1`, default `0.1`
prod / `1.0` dev). PII, bodies, cookies, query strings, and breadcrumbs stay scrubbed.

## OAuth Callbacks

Use `https://logosai.ymiao.dev` as homepage URL and these exact callback URLs:
- Google: `https://logosai.ymiao.dev/api/auth/callback/google`
- GitHub: `https://logosai.ymiao.dev/api/auth/callback/github`

## D1 Migration Verification

Run `npm run test:db:migrations` inside `backend/` (uses local disposable D1
databases, no credentials required) to verify fresh install, upgrades from `0001`,
`0003`, and `origin/main` (override with `-- --base-ref <commit>`), repeat-apply,
and rollback. Local checks do not replace a staging/remote check before production.
