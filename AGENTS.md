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
- Handle at least one failure path alongside the happy path.

## Readability and Safety

- Keep `strict: true`. Treat untrusted JSON, storage, route state and stream payloads as `unknown` until a schema or guard validates the fields in use.
- Await or return promises. For intentionally detached work, handle rejection and define who cancels it. A `void` prefix alone leaves failures unhandled.
- Prefer function components. Derive values during render, put user actions in handlers and reserve effects for external synchronization. Clean up subscriptions, timers and obsolete requests.
- Keep production complexity at most 10 and nesting depth at most 3. Treat the 50-line function, 300-line file and four-parameter warnings as prompts to review responsibilities. Keep cohesive JSX together.
- Fix the cause of lint failures. Do not weaken rules, add suppressions or use unchecked casts just to pass lint. Keep rule definitions in `eslint.config.mjs` and regression tests in `tooling/`.

## Naming

- React components: `PascalCase.tsx` (`frontend/components/ui/` primitives keep `kebab-case`).
- React hooks: `useCamelCase.ts` / `useCamelCase.tsx`.
- Other TS/JS modules: `kebab-case`.

