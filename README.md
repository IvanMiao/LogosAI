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
[`cloudflare/fixtures/local-test-account.json`](./cloudflare/fixtures/local-test-account.json).

For hot reload, secrets, and deployment, see [Operations](./docs/ops.md).

## Docs

- [AGENTS.md](./AGENTS.md): engineering rules, architecture boundaries, and verification commands.
- [Architecture](./docs/architecture.md): domain glossary, system topology, API/sync contracts, and UX invariants.
- [Operations](./docs/ops.md): local Worker setup, secrets, OAuth callbacks, D1 migrations, and deployment.
- [Roadmap](./docs/roadmap.md): current priorities, planned slices, and deferred scope.
- [ADRs](./docs/adr/): lasting architecture decisions.
