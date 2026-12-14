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
`--squash` for fragmented commits. PRs and pushes to `main` run CI only.
Both `frontend` and `backend` must pass. Documentation-only changes under
docs/, README.md and AGENTS.md retain both check names but skip workspace checks.
Reproduce the jobs with `npm run check:frontend` and `npm run check:backend`
from the root, plus `npm run check:db` for migrations.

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

Creating the remote `vX.Y.Z` tag starts full CI. Once both checks pass,
the production job checks the main tip and migration approval, builds the
frontend, rechecks the tip and deploys Worker and assets together. Each
version gets its own release SHA. After verification, publish the notes
with `gh release create "$version" --verify-tag --generate-notes`. Publishing
notes on an existing tag does not trigger a second deployment.

CI verifies the homepage and
`/api/health`. A challenge on either is reported as unverified and still
requires an external check. CI separately calls `GET /api/ready` on the deployed
`logosai-cloud` Worker through a temporary Wrangler remote service binding
(`.github/scripts/readiness.json`). This uses the production deploy credentials
and needs no public preview route, WAF exception or direct D1 access.
The Worker checks the release SHA, matching HTML from Assets and a read of
the D1 reading schema. CI generates a random bearer token per deploy and
only its SHA-256 digest is bound to the Worker. Manual builds without these
bindings return 404 on this path.

Readiness must pass. If the binding cannot connect, check Wrangler authentication,
the account and the service name. A 404 can indicate a mismatched release token.
A 503 indicates a failed asset or database check. A failed probe fails the job
after deployment without rollback. Re-run the latest deploy job after correcting
the cause.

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
- For `0007`, verify the user settings row count and key presence before and
  after migration without dumping credentials. Existing IDs and ciphertext
  remain unchanged. Keep the existing encryption key.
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

Run `npm run check:db` from the root (uses local disposable D1
databases, no credentials required) to verify fresh install, upgrades from `0001`,
`0003`, and `origin/main` (override with `-- --base-ref <commit>`), repeat-apply,
and rollback. Local checks do not replace a staging/remote check before production.
