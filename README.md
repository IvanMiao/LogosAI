<div align="center">
  <img src="./docs/logo.png" alt="LogosAI Logo" width="280" />
</div>

# LogosAI

LogosAI is a source-grounded AI reading workspace for difficult texts. Import a
text, select a passage for help, run a close reading, and keep notes and AI
outputs attached to the source context.

## Run locally

If you already use local D1, review [existing local data](./docs/ops.md#existing-local-data) before upgrading.

For daily development with hot reload, use Node 22.13+ (22.x) or 24+
from the repository root.

```bash
npm ci
npm run setup
npm run dev
```

Setup creates `backend/.env` or migrates an existing `backend/.dev.vars` with
its keys intact. See [local setup](./docs/ops.md#local-worker-setup) if both files exist.

Open <http://localhost:5173> and sign up. After the first setup, run just
`npm run dev`. Repeat setup for new local migrations. Use `npm run check:fast`
during development and `npm run check` before delivery.

For a Docker preview of the built SPA, run `make up` instead. Use `make logs`
and `make down`. The [test account](./backend/fixtures/local-test-account.json)
is seeded only in Docker. See [Operations](./docs/ops.md) for local data upgrades and deployment.

## Docs

- [AGENTS.md](./AGENTS.md): engineering workflow and verification commands.
- [Operations](./docs/ops.md): local Worker setup, secrets, OAuth callbacks, D1 migrations, and deployment.
- [Roadmap](./docs/roadmap.md): product direction.
- [ADRs](./docs/adr/): lasting architecture decisions.
- UI: [theme tokens](./frontend/index.css) define paired surface/foreground colors (use `surface-chrome` for toolbars and sidebars, `paper` for reading, `card` for panels; `*-subtle` for status washes). See [Badge variants](./frontend/components/ui/badge-variants.ts) for status styles.
