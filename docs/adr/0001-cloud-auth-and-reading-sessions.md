# ADR 0001: Cloudflare auth and durable reading sessions

- 状态：Accepted. [ADR 0002](0002-worker-ai.md) supersedes the original AI service boundary.
- 日期：2026-08-09
- 决策者：Product owner + engineering
- 文档核对：2026-12-14，已更新 AI 调用路径和并发保护说明。

## Context

The existing browser-only workspace could preserve reading work on one device,
but it had no account boundary, cross-device continuation, or safe way to keep a
per-user Gemini key. The product owner explicitly requested account login via
email/password, Google, or GitHub; Cloudflare-hosted user data; convenient
reading-session management; and very clear code ownership.

The original decision kept the existing analysis service during the auth and
storage migration. [ADR 0002](0002-worker-ai.md) later moved model orchestration
into the Worker. The diagram reflects the current deployment.

## Decision

Use a Cloudflare Worker as the canonical application and API origin:

```text
Browser
  │ same-origin cookies and /api requests
  ▼
Cloudflare Worker (Hono)
  ├── Worker Assets ────────────► React SPA and hashed static files
  ├── Better Auth ───────────────► D1 auth tables
  ├── account/workspace/reading ─► D1 application tables
  └── request-scoped AI client ──► Gemini
```

### Identity

Better Auth owns users, accounts, sessions, verification records, password
hashes, and Google/GitHub OAuth. Email/password registration is always enabled;
each social provider is enabled only when both of its configured credentials
exist. Session cookies are HTTP-only and secure in production.

### User credentials

The Worker encrypts each Gemini key using AES-256-GCM with a random 96-bit IV.
The user ID is authenticated associated data, so a ciphertext copied to another
account cannot be decrypted there. D1 stores ciphertext, IV, and a display-only
last-four hint. The Worker receives plaintext when the user saves the key and
decrypts it for each AI request. The Worker never persists plaintext. Settings
reads return only key presence and the hint.

### Reading data

`reading_session` is the durable aggregate root. It owns:

- the imported source text and user-visible title;
- document, paragraph, and selection anchors;
- notes, explanations, translations, vocabulary entries, and close reads;
- active anchor identity and a server revision.

The API validates and replaces one full aggregate in a D1 batch. Ownership is
checked before every write or delete. Workspace preferences are stored
separately per user.

`ReadingSessionSnapshot` groups the existing document, anchor, and artifact
types at the cloud boundary. The browser merges cloud data with a user-scoped
cache and debounces aggregate writes. A local sync journal records dirty IDs
and deletion tombstones before the debounce window; failed sync is visible and
retryable. This journal preserves local intent across reloads, not cross-device
conflict resolution. Reading view snapshots remain device-local; see
[workspace journey tests](../../frontend/tests/workspace/workspace-journey.test.tsx).

## Consequences

Positive:

- Auth and user data have one same-origin security boundary.
- Static React assets are globally cached and deploy with the Worker.
- The Worker isolates model orchestration in `backend/src/ai/`.
- Route ownership is explicit in `backend/src/app.ts`.
- An unavailable Cloudflare sync does not immediately destroy in-browser work.
- OAuth providers can be added operationally without changing the UI contract.

Costs and limits:

- The configured browser origin is `https://logosai.ymiao.dev`; `workers.dev`
  is disabled.
- The initial aggregate sync used last-writer-wins writes without revision
  checks, allowing stale clients to overwrite work. PRs #49/#50 subsequently
  added conditional writes and conflict copies. The browser now merges independent
  content edits against a saved baseline and asks for a decision on overlapping
  edits; D1 writes still replace the aggregate conditionally. The current protocol
  is maintained in [reading sync tests](../../frontend/tests/reading/reading-sync.test.ts) and [backend concurrency tests](../../backend/tests/reading-concurrency.test.ts).
- Source text and notes rely on Cloudflare's platform encryption at rest; only
  the Gemini credential has additional application-level encryption. This is
  not end-to-end encryption.
- Google and GitHub require externally created OAuth applications and cannot be
  made operational from repository code alone.

## Rejected alternatives

- **Direct D1 REST calls from a separate analysis service** would require
  additional Cloudflare credentials and split data access across services.
  The Worker binding keeps application data access inside the auth boundary.
- **Keep API keys only in localStorage:** this prevents safe cross-device use and
  exposes long-lived credentials to any successful browser script injection.
- **Adopt a separate hosted auth vendor:** unnecessary while Better Auth supports
  D1 and the requested email/social flows in the same Worker boundary.

## Operational checks

Deployment prerequisites and commands are maintained in
[Operations](../ops.md); verification commands are in
[AGENTS.md](../../AGENTS.md#verification). Production readiness also requires a
recorded smoke test of registration/login, enabled OAuth providers, key settings,
session reload, and sign-out against the deployed origin. This ADR records the
architecture decision, not completion of those checks.
