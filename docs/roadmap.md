# LogosAI Roadmap

Focus: make the core loop (`import -> read -> ask on passage -> continue -> return`)
fast, reliable, and simple to evolve.

## Now

1. **Architecture consolidation**
   - Introduce a shared TypeScript package (`packages/shared`) as the single source of truth for domain types, Zod schemas, model registry (removing SQL `CHECK` model migrations), and SSE envelopes.
   - Evaluate and execute moving the ~1k-line Python AI runner into TypeScript/Hono (removing LangChain and the Fly.io hop after validating Gemini 4 long-thinking SSE stability).
   - Deepen the frontend workspace state layer into a unified pure-TS store (`useSyncExternalStore`) to replace the 18-hook chain and `WorkspaceController` prop drilling.
2. **Explain quality baseline (N3)**
   - Run real-model evals on `docs/evals/workspace_alpha.jsonl` (saving model, prompt version, context policy, output, latency, and manual review notes) instead of structural JSONL checks only.
3. **Return-use evidence (R1)**
   - Observe real readers (non-friends) on real texts to verify strongest reader + text + task fit, BYOK/import friction, and why readers return.

## Next

- **Unified AI task & provenance contract:** merge Close Reading and Anchor skills onto one streaming endpoint with `request_id`/`trace_id` identity and persisted provenance (`model`, `prompt_version`, `context_policy`, `usage`).
- **Explain-dedicated prompt & context policy:** compare quote / paragraph / neighborhood / full-text strategies against the N3 baseline.
- **Multi-turn discussions (E2) & cross-reading references (E4):** per-session follow-up threads without mutating anchors, plus preview/jump across sessions.
- **Durable server-side AI tasks (E7):** decouple task creation (`POST /api/tasks`) from resumable SSE (`GET /api/tasks/:id/events`) and persist AI artifacts directly from the server to D1.

## Deferred (wait for evidence)

- PDF, EPUB, and web import (build only once a format demonstrably blocks real readers).
- RAG, vector DBs, knowledge graphs, proactive memory/agents (E6), collaboration, and public feeds.
- Pricing and broad acquisition (wait until core value and repeat use are evidenced).
