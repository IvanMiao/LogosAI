# LogosAI Operations

The Worker serves the SPA and API from one origin. Use Node 22.13+ (22.x)
or 24+ for local development.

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

### Existing local data

Wrangler keys local D1 storage by database ID. If you have data from before
the switch to a local ID, stop local processes, back up `backend/.env` and
`backend/.wrangler` together, and export **before** switching checkouts.
Run these commands from `backend/` with the old configuration.

```bash
umask 077
npx wrangler d1 export LOGOSAI_DB --local --output=.wrangler/transfer.sql
```

With the new checkout, restore the same encryption key and import into a
**fresh** local database before running setup. Never import over an existing
database. Keep the export private and verify your sessions before discarding it.

```bash
npx wrangler d1 execute LOGOSAI_DB --local --file=.wrangler/transfer.sql
```

Docker uses a separate volume. Back it up separately before upgrading.
Keep its original keys and use the same local export/import process inside
the respective containers with the volume mounted at the Wrangler state path.

## Deployment configuration

`backend/wrangler.jsonc` contains local defaults. Keep it valid JSON for the
configuration generator. In the GitHub `production` environment, set these
individual secrets for the deploy job.

| Secret | Value |
| --- | --- |
| `PRODUCTION_ORIGIN` | HTTPS origin such as `https://app.example.com` without a trailing slash |
| `WORKER_NAME` | Worker service name |
| `D1_DATABASE_NAME` | Existing database name |
| `D1_DATABASE_ID` | Matching database UUID |
| `CLOUDFLARE_ACCOUNT_ID` | Deployment account |
| `CLOUDFLARE_API_TOKEN` | Deployment token without D1 write access |

For manual administration, supply the first four values in a trusted shell
and run `npm run config:production -w backend` from the root. This generates
two ignored files under `backend/`. Regenerate after changing targets.
Use `--config wrangler.production.json` for production Wrangler commands
run from `backend/`. Verify the account and target before making changes.
Do not place deployment settings in Vite variables or publish generated files.

## Worker secrets and OAuth

Use Wrangler secret storage for `BETTER_AUTH_SECRET` and
`CREDENTIALS_ENCRYPTION_KEY`. Generate keys only when provisioning a new
installation. Preserve the existing encryption key for stored credentials.

For each enabled OAuth provider, set the corresponding `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` secrets.
Register the configured origin plus `/api/auth/callback/google` or
`/api/auth/callback/github` with that provider.

Optional monitoring settings include `SENTRY_DSN`, `SENTRY_ENVIRONMENT`,
`SENTRY_RELEASE` and `SENTRY_TRACES_SAMPLE_RATE`. The client bundle exposes
its `VITE_*` values. Use only a verified public alias for `VITE_CONTACT_EMAIL`
or leave it unset to use the feedback form.

## Migrations and releases

Run `npm run check` and `npm run check:db` from the root. CI only tests
disposable databases. For a changed migration tree, review the SQL, backup
and recovery plan at the tested main tip. An administrator applies compatible
migrations manually with `npm run db:migrate:remote -w backend` using the
target settings above. Verify the resulting schema and pending list before
setting the production variable `D1_MIGRATIONS_TREE` to the output of
`git rev-parse HEAD:backend/migrations`.

Restrict production deployments to protected release tags. Push a fresh
`vX.Y.Z` tag at the tested `main` tip after checks and migration approval.
CI verifies the tag, builds and deploys Worker and assets together, then
checks the public endpoints and the deployed release via a service binding.
A challenged public endpoint requires external verification. Readiness is
mandatory. A failed post-deploy check does not roll back automatically.
For rollback, revert through a PR and release a new version. Preserve applied
migrations and repair schema issues with forward migrations.
