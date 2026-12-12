<div align="center">
  <img src="./docs/logo.png" alt="LogosAI Logo" width="280" />
</div>

# LogosAI

LogosAI is a source-grounded AI reading workspace for difficult texts. Import a
text, select a passage for help, run a close reading, and keep notes and AI
outputs attached to the source context.

## Run locally

```bash
make up
```

Open <http://localhost:5173>. Use `make logs` to follow service output and
`make down` to stop the stack. Local test account credentials are in
[`backend/fixtures/local-test-account.json`](./backend/fixtures/local-test-account.json).

For a native checkout, run `npm ci` once at the repository root with Node 22.13+
(22.x) or 24+. Run `npm run check` for all workspaces. Use `npm run dev -w frontend`
and `npm run dev -w backend` in separate terminals after setup.

For hot reload, secrets, and deployment, see [Operations](./docs/ops.md).

## Docs

- [AGENTS.md](./AGENTS.md): engineering rules, architecture boundaries, and verification commands.
- [Architecture](./docs/architecture.md): domain glossary, system topology, API/sync contracts, and UX invariants.
- [Operations](./docs/ops.md): local Worker setup, secrets, OAuth callbacks, D1 migrations, and deployment.
- [Roadmap](./docs/roadmap.md): current priorities, planned slices, and deferred scope.
- [ADRs](./docs/adr/): lasting architecture decisions.
