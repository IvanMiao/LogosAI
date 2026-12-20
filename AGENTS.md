# Engineering Rules

React + Vite + TypeScript frontend (`frontend/`), Cloudflare Worker with Hono +
Better Auth + D1 and Gemini (`backend/`), shared TypeScript contracts (`packages/shared/`).

## UI changes and design exploration

- For UI changes and design exploration, present the proposal using an isolated
  preview outside the project. Show Before and After side by side in one image.
- Wait for explicit user approval before implementing UI changes in the project.
  Implement only the approved parts. Requests for suggestions, previews, or
  further iterations do not authorize implementation.
- Non-UI work follows the normal engineering workflow without this approval step.

## Verification

Run npm commands from the repository root. Use `npm ci` on a fresh checkout or
after a lockfile change. Maintain one root `package-lock.json` for all workspaces.

For code, dependency or tooling changes, run the full check before delivery.

```bash
npm run check
```

This runs repository lint, type checks for all three workspaces, tooling tests,
frontend and backend tests, and the frontend production build. For D1 schema
or migration tooling changes, also run `npm run test:db:migrations -w backend`.

## Non-Negotiables & Delivery

- Branch from `main` and target `main` with PRs. Prefer rebase merges. Squash
  fragmented commits when appropriate. Deploy only by pushing a new
  `vX.Y.Z` tag at the tested `main` tip. Follow `docs/ops.md` for releases.
- Never run remote D1 migrations in CI. Follow `docs/ops.md` for manual approval.
- Keep changes small, reviewable, reversible, and explicit over clever.
- Make atomic commits. Follow conventional commits. Each commit is one topic + one phrase. Never add `Co-Authored-By`.
- Do not introduce new dependencies unless they solve a concrete problem.
- Handle at least one failure path alongside the happy path.

## Readability and Safety

- Keep `strict: true`. Treat untrusted JSON, storage, route state and stream payloads as `unknown` until a schema or guard validates the fields in use.
- Await or return promises. For intentionally detached work, handle rejection and define who cancels it. A `void` prefix alone leaves failures unhandled.
- Prefer function components. Derive values during render, put user actions in handlers and reserve effects for external synchronization. Clean up subscriptions, timers and obsolete requests.
- Keep production complexity at most 10 and nesting depth at most 3. Treat the 50-line function, 300-line file and four-parameter warnings as prompts to review responsibilities. Keep cohesive JSX together.
- Fix the cause of lint failures. Do not weaken rules, add suppressions or use unchecked casts just to pass lint. Keep rule definitions in `eslint.config.mjs` and regression tests in `tooling/`.

When available, use `react-readability-standardize` for component and hook
refactors and `typescript-readability-standardize` for contracts, validation
and async control flow.

For frontend work, check the [design system](docs/architecture.md#frontend-design-system)
and `frontend/components/ui/` before hand-styling a control or panel.

## Naming

- React components: `PascalCase.tsx` (`frontend/components/ui/` primitives keep `kebab-case`).
- React hooks: `useCamelCase.ts` / `useCamelCase.tsx`.
- Other TS/JS modules: `kebab-case`; TS tests: `kebab-case.test.ts(x)`.
- Docs/assets: lowercase `kebab-case`.
- Ecosystem names (`README.md`, `AGENTS.md`, `Dockerfile`, `Makefile`, `*.config.*`) stay standard.

## Architecture Boundaries

- `frontend/client-api/`: transport only; never import `app/`, `components/`, or `pages/`.
- `frontend/features/`: domain logic; never import `app/` or `pages/`.
- `frontend/pages/**/components/`: typed props/callbacks only; never import `client-api/`.
- `backend/src/app.ts` registers Worker routes and auth middleware.
- `backend/src/ai/` keeps Gemini calls request-scoped. Keep Hono in `ai-routes.ts` and persistence outside the AI pipeline. Never persist plaintext keys or log prompts.
- Share runtime-independent contracts through `@logosai/shared/*` in `packages/shared/src/`. Neither application may import the other's implementation.

## Database Migrations

- `backend/migrations/` is append-only (`NNNN_description.sql`). Never edit applied SQL files.
- Reuse the migration checks above for routine schema additions. Add focused assertions only for data transformations or rule changes.

## Documentation

One owner per topic; update in place instead of copying. Raw logs, screenshots,
and notes go in ignored `docs/local/`; superseded docs in ignored `docs/archive/`.

| Topic | Owner |
| --- | --- |
| Entry & local run | `README.md` |
| Engineering rules & checks | `AGENTS.md` |
| Architecture, domain, API & UX invariants | `docs/architecture.md` (executable UX spec: `frontend/tests/workspace/workspace-journey.test.tsx`) |
| Setup, secrets, OAuth, migrations, deploy | `docs/ops.md` |
| Priorities & deferred scope | `docs/roadmap.md` |
| Lasting architecture decisions | `docs/adr/` |
