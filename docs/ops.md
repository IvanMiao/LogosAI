# LogosAI Operations

The Cloudflare Worker (`backend/`) is the canonical origin (`https://logosai.ymiao.dev`),
serving the React SPA via Worker Assets, owning Better Auth + D1, and streaming
Gemini responses directly. Use Node 22.13+ (22.x) or 24+ for local development.

## Local Worker Setup

Follow the [root quickstart](../README.md#run-locally). Setup creates
`backend/.env` only if missing, builds Worker Assets and applies local
D1 migrations. It refuses to generate a replacement key for existing local
D1 data. Restore your original file if needed.

Run `npm run setup` to move an existing `backend/.dev.vars` to `backend/.env`.
If both files exist, setup stops. Merge them manually, preserving the encryption
key used by local D1, then remove `backend/.dev.vars` and rerun setup.
Wrangler gives `.dev.vars` precedence over `.env`. Docker uses the checked-in
`backend/.env.docker` fixture as `backend/.env` inside the image. Keep personal
secrets out of this fixture and `backend/.env.example`.

The required values are

- `BETTER_AUTH_SECRET` with at least 32 random bytes
- `CREDENTIALS_ENCRYPTION_KEY` with exactly 32 random bytes, base64 encoded

The development command starts Vite on port 5173 and Wrangler on 8787.
Save a Gemini key in Settings. The app ignores root `.env` keys.

Leave Google/GitHub OAuth vars empty locally; `/api/public/auth-config` hides
unconfigured providers automatically.

## Public contact

The public terms and privacy pages link to the feedback form by default.
Confirm it accepts privacy requests and a return address before launch.
To publish an email instead, verify that the alias receives mail, set the GitHub
Actions variable `VITE_CONTACT_EMAIL` to the public alias (for example
`contact@logosai.ymiao.dev`), then rebuild and deploy the frontend.
Keep the private forwarding destination out of all Vite variables.

## Production Resources

- Worker: `logosai-cloud` (`workers_dev: false` in `backend/wrangler.jsonc`)
- Canonical URL: `https://logosai.ymiao.dev`
- D1 database: `logosai-users` (`b5d33fc3-5c6c-4646-a27f-5fe826eab5fd`, jurisdiction EU / EEUR)

## Deploy

Open PRs against `main`. Prefer `gh pr merge <number> --rebase` and use
`--squash` for fragmented commits. PRs and pushes to `main` run CI only;
both `frontend` and `backend` checks must pass.

### Production releases

After main CI passes, verify any D1 migrations as described below. An admin
pushes a fresh stable version tag at the tested main tip. Replace the example
version with the next release number.

```bash
git fetch origin main --tags
version=v0.3.3
git tag -a "$version" origin/main -m "Release $version"
git push origin "refs/tags/$version"
```

Creating the remote `vX.Y.Z` tag starts full CI and deploys Worker and assets
together once checks and migration approval pass. After verification, publish
notes with `gh release create "$version" --verify-tag --generate-notes`.

If public probes are challenged by Cloudflare, confirm externally. If the
post-deploy readiness probe (`.github/scripts/check-health.mjs`) fails on
binding connection, 404, or 503, inspect Wrangler auth/service binding, release
token, assets, or D1 health, fix the cause, and re-run the deploy job (deploy
does not auto-rollback).

Allow only tags matching `v*.*.*` in the production environment. Restrict
creation of these tags to repository admins and block updates and deletion.
Keep production credentials in this environment. Store `CLOUDFLARE_ACCOUNT_ID`
and `CLOUDFLARE_API_TOKEN` (omit D1 Write) there.

CI never applies remote migrations. A changed migration tree blocks
deployment across subsequent versions. Review the SQL and recovery plan,
verify local migration tests, and use a clean checkout of the exact latest
main SHA. Apply backward-compatible migrations manually with local admin
credentials. Verify the schema and pending list before recording approval.

```bash
(cd backend && npm run db:migrate:remote)
(cd backend && npx wrangler d1 migrations list logosai-users --remote)
# Only after verification
gh variable set D1_MIGRATIONS_TREE -e production -b "$(git rev-parse HEAD:backend/migrations)"
```

Retry a failed tag run only while its SHA is still the main tip. Otherwise,
release a new version. To roll back, revert the faulty code via a PR to
`main` and push a new version tag. Preserve applied migrations and repair
schema issues with a reviewed forward migration.

### Worker AI release checks

- Run `npm run check:backend` from the root. The workerd test uses disposable D1,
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
- If streams regress, revert the failing change via a PR to `main` to restore the last
  verified Worker implementation that calls Gemini directly. Push a new
  version tag and repeat the stream checks. Preserve applied
  D1 migrations, stored model IDs and the existing encryption key.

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

Run `npm run check:db` from the root (see `backend/scripts/check-d1-migrations.mjs`).
Local checks do not replace a staging/remote check before production.

### One-time baseline reset (`0001_better_auth.sql` + `0002_app_schema.sql`)

When upgrading an existing pre-launch database from the legacy `0001_auth_and_reading.sql`
through `0007_model_registry.sql` history to the clean baseline, clear the old tables and
`d1_migrations` history before applying the new baseline:

```bash
# Local development: wipe local Miniflare state and reapply migrations
rm -rf backend/.wrangler/state/v3/d1
(cd backend && npm run db:migrate:local)

# Remote production (pre-launch reset only — drops all existing rows)
(cd backend && npx wrangler d1 execute logosai-users --remote --command "
  PRAGMA foreign_keys = OFF;
  DROP TABLE IF EXISTS reading_artifact;
  DROP TABLE IF EXISTS reading_anchor;
  DROP TABLE IF EXISTS reading_document_content;
  DROP TABLE IF EXISTS reading_session;
  DROP TABLE IF EXISTS workspace_preferences;
  DROP TABLE IF EXISTS user_provider_credential;
  DROP TABLE IF EXISTS user_settings;
  DROP TABLE IF EXISTS verification;
  DROP TABLE IF EXISTS account;
  DROP TABLE IF EXISTS \"session\";
  DROP TABLE IF EXISTS \"user\";
  DROP TABLE IF EXISTS d1_migrations;
  PRAGMA foreign_keys = ON;
")
(cd backend && npm run db:migrate:remote)
(cd backend && npx wrangler d1 migrations list logosai-users --remote)
gh variable set D1_MIGRATIONS_TREE -e production -b "$(git rev-parse HEAD:backend/migrations)"
```
