# Engineering Rules

React + Vite + TypeScript frontend (`frontend/`), Cloudflare Worker with Hono +
Better Auth + D1 (`cloudflare/`), and FastAPI + Pydantic AI backend (`backend/`).

## Verification

Run the checks for every area you change:

```bash
(cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest)
(cd frontend && npm run lint && npx tsc --noEmit && npm test && npm run build)
(cd cloudflare && npm run check)
```

For D1 schema changes, also run `(cd cloudflare && npm run test:db:migrations)`.

## Non-Negotiables & Delivery

- Branch from dev and target dev with PRs. Release only via a dev to main merge commit.
- Never run remote D1 migrations in CI. Follow docs/ops.md for manual approval.

- Keep changes small, reviewable, reversible, and explicit over clever.
- Make atomic commits (one logical change per commit). Never add `Co-Authored-By`.
- Do not introduce new dependencies unless they solve a concrete problem.
- Preserve TypeScript strictness (`strict: true`) and Python typing.
- Prefer functional React components; keep functions under ~50 lines where practical; cyclomatic complexity `<= 10`.
- Handle at least one failure path alongside the happy path.

## Naming

- React components: `PascalCase.tsx` (`frontend/components/ui/` primitives keep `kebab-case`).
- React hooks: `useCamelCase.ts` / `useCamelCase.tsx`.
- Other TS/JS modules: `kebab-case`; TS tests: `kebab-case.test.ts(x)`.
- Python modules/tests: `snake_case.py`; docs/assets: lowercase `kebab-case`.
- Ecosystem names (`README.md`, `AGENTS.md`, `Dockerfile`, `Makefile`, `*.config.*`) stay standard.

## Architecture Boundaries

- `frontend/client-api/`: transport only; never import `app/`, `components/`, or `pages/`.
- `frontend/features/`: domain logic; never import `app/` or `pages/`.
- `frontend/pages/**/components/`: typed props/callbacks only; never import `client-api/`.
- `cloudflare/src/app.ts`: centralizes all Worker routes and auth middleware.
- `backend/`: stateless AI runner behind `X-LogosAI-Gateway` and `X-Gemini-Key` (never persists keys).

## Database Migrations

- `cloudflare/migrations/` is append-only (`NNNN_description.sql`); never edit applied SQL files.
- Reuse generic migration checks (`npm run test:db:migrations`) for routine schema additions; add focused assertions only for data transformations or rule changes.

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
