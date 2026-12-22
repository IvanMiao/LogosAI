# LogosAI Architecture & Contracts

LogosAI is a source-grounded AI reading workspace. Source text is the primary
object; AI outputs attach to explicit source positions; AI never overwrites user notes.

## Domain Glossary

| Term | Meaning |
| --- | --- |
| Document | Imported source text with identity, title, and source type (`paste` / `file`). |
| Reading session | Durable aggregate root owning one Document, its Anchors, Notes, and Artifacts. |
| Anchor | Internal source coordinate (`document` / `paragraph` / `selection`, quote, normalized hash, UTF-16 start/end offsets); never shown as UI jargon. |
| Artifact | Note or AI output (`note`, `explanation`, `translation`, `vocabulary`, `close_read`) linked to an Anchor. |
| Skill | Anchor-scoped AI action (`explain`, `translate`, `vocab`); each run creates a new Artifact. |
| Close Reading | Whole-document analysis split into `[[OVERVIEW]]`, per-paragraph `[[Pn]]`, and `[[SYNTHESIS]]` blocks. |
| History | Explicit per-session query view of saved Artifacts and Notes. |
| Revision | Server-side session version checked via `If-Match` on `PUT` / `DELETE`. |
| Baseline / Journal | Client-local confirmed content hashes and dirty/delete queue powering 3-way merge and reload recovery. |

## Topology

```text
Browser (React 19 + Vite + TypeScript SPA)
  └─ same-origin cookies & /api/*
Cloudflare Worker (Hono — logosai.ymiao.dev)
  ├─ Worker Assets ────────────► React SPA
  ├─ Better Auth ──────────────► D1 auth tables
  ├─ /api/account, /workspace, /reading-sessions ─► D1 app tables
  └─ authenticated AI routes ──► TypeScript pipeline ─► @google/genai ─► Gemini API
```

The frontend and Worker import reading and workspace contracts, model definitions, SSE types and marker parsing
from `packages/shared/src/`. [ADR 0001](adr/0001-cloud-auth-and-reading-sessions.md)
records the original auth and storage boundary. [ADR 0002](adr/0002-worker-ai.md)
covers the AI migration and future Python compute options.

## AI API & Streaming Contracts

The public Worker liveness probe `GET /api/health` returns `{"status":"ok"}`
without querying D1 or a model. Both AI routes require Better Auth, validate
input with Zod, and load the signed-in user's encrypted key. Each request gets
its own Google Gen AI SDK client. The SDK creates fresh outbound headers with
`x-goog-api-key` and parses the provider stream. The Worker configures the SDK's
fetch to reject redirects and enforce cancellation and timeouts. Only the
Worker speaks the [Gemini API](https://ai.google.dev/api/generate-content).

| Endpoint | Purpose |
| --- | --- |
| `POST /api/anchors/run` | Anchor skills (`explain`, `translate`, `vocab`) via SSE. |
| `POST /api/analyze/stream` | Whole-document Close Reading via SSE (pass `paragraphs` for aligned blocks). |

- **Models** — [The shared registry](../packages/shared/src/models.ts) controls the settings menu, Worker validation and generation parameters. Migration `0007` keeps a nonempty ID in D1. A retired stored ID reads as the default. Unknown request IDs get HTTP 422. Each provider call has a 20-minute timeout.
- **Pipeline:** `detect` (Flash Lite) -> optional `correct` (skipped when `paragraphs` are supplied so verbatim quotes stay aligned) -> `interpret` (selected model). Close Reading normalizes tag variants and retries once (`stage: retry`, client discards partial text) if paragraph markers are missing or out of order.
- **SSE rules:** Both streams emit `stage`, optional `thinking` (thought summary delta; excluded from `done.result`, cleared on retry, stored locally only), `chunk`, `done`, and `error`. `/api/anchors/run` tags every event with `request_id`, `trace_id`, and `anchor_id`; client rejects missing `done`, premature EOF, or identity drift, preserving partial text as `failed` with Retry.

The client can cancel the upstream fetch. An incomplete provider stream, blocked
generation or output limit produces a sanitized SSE error. A completed stream
with no visible text gets one non-streaming fallback. After a structural retry,
the second close reading is returned even if the markers remain imperfect.

## Data, Sync & Privacy Invariants

Reading session PUTs allow 8,000,000 bytes of JSON. Document text, each artifact body and each combined raw and normalized quote have separate 1,980,000-byte UTF-8 budgets. This leaves space for D1 row metadata. Oversize writes return 413 before persistence.

- **Credentials:** User Gemini keys are encrypted in D1 with AES-256-GCM (96-bit random IV, user ID as AAD). Reads return only `hasApiKey` and last-four `apiKeyHint`. The Worker decrypts the key for the current request only.
- **Storage & telemetry:** Source texts and notes rely on Cloudflare platform encryption at rest (not E2E). Sentry strips source text, notes, prompts, credentials, cookies, query strings, and user identity. Worker AI spans record stage, model and first-token timing. Prompt and response capture is disabled.
- **Optimistic concurrency & conflict recovery:** `PUT` and `DELETE` on `/api/reading-sessions/:id` require `If-Match: "<revision>"` (`"0"` for new sessions; `428` if missing, `409` on mismatch via D1 triggers in migration `0003`). On `409`, the client fetches once and 3-way merges against the local baseline: independent edits merge automatically; overlapping edits pause sync for that session and surface in-place conflict review without auto-creating `(conflict copy)` duplicates.
- **Reload recovery:** Any locally persisted `running` artifact loads as `stopped` and offers Retry; active anchor validation prevents cross-session snapshot corruption.

## Frontend design system

Start in [components/ui](../frontend/components/ui/) when adding a view. Keep the
workspace controls compact and high contrast. Let source text and analysis share
a quiet paper surface and respect the user's reading preferences.

| Need | Start with | Keep in the caller |
| --- | --- | --- |
| Action or navigation | `Button` with `default`, `secondary`, `outline`, `ghost`, `link` or `destructive` | Explicit button type, accessible name for `size="icon"`, `asChild` for a link |
| Single or multiline text | `Input` or `Textarea` | Label, value, validation, `aria-invalid` and error association via `aria-describedby` |
| Filter a collection | `SearchField` | Required `label`, query, event handler and optional ref. Use `wrapperClassName` for layout |
| Bordered panel | `Card`, optionally with `CardHeader`, `CardContent` and `CardFooter` | Width, placement and padding. Preserve native form, list and article semantics |
| Status or divider | `Badge` (`default`, `secondary`, `success`, `warning`, `destructive`, `outline`, `flat`) or `Separator` | Status text and any live region |
| Focus-managed overlay | `Dialog`, `DropdownMenu` or `Select` | Trigger, names, options and callbacks |

```tsx
import { SearchField } from '@/components/ui/search-field';

<SearchField
  label="Search reading sessions"
  placeholder="Search sessions…"
  value={query}
  onChange={event => setQuery(event.target.value)}
/>
```

[Frontend CSS](../frontend/index.css) owns the Tailwind theme. Pair surface and
foreground tokens, e.g. `bg-paper text-paper-foreground`. Use `background` for
the shell, `surface-chrome` for toolbars and sidebars, `card` for panels,
`popover` for menus and `input` for fields. Reserve `primary` for the main
action, `secondary` for supporting actions, `accent` for emphasis, `success` for
confirmations, `destructive` for destructive actions and `error-foreground` for
errors; `success-subtle`, `warning-subtle`, `danger-subtle` and `info-subtle`
provide low-contrast semantic status washes.

- Use square corners and `border-2 border-border` on controls. Use `shadow-hard-sm`
  (2px) for compact controls, `shadow-hard` (4px) for standard actions and panels,
  and `shadow-hard-lg` (8px) for dialogs and prominent surfaces. Use `shadow-none`
  for flat states. Register new shadow names in [cn](../frontend/utils/class-name.ts)
  so overrides work.
- Use Tailwind spacing directly. Start with `gap-2` inside a control group,
  `gap-4` between fields and `gap-6` between sections. Use the default mono face
  for controls, `font-brand` for identity and sans for extended explanatory copy.
  Keep fields at `text-base` on narrow screens.
- Compose locally first. When three uses share intent and behavior, move the
  pattern to a domain component or add a shared variant. Keep file pickers,
  sliders, checkboxes and source selection behavior native where appropriate.
  Check keyboard focus, disabled and error states when changing primitives.

## Routes & Core UX Invariants

Executable behavioral spec lives in [`frontend/tests/workspace/workspace-journey.test.tsx`](../frontend/tests/workspace/workspace-journey.test.tsx) (plus sibling tests in `frontend/tests/workspace/`). Keep these invariants intact:

- **Routes:** `/app` restores the most recent session; `/app/readings/:documentId` opens a session (`?artifact=` opens a saved artifact, `?view=history` opens History); `/app/new` opens import; `/app/settings` and `/app/about` use `AppPageFrame`. URLs locate state only and never grant cross-account access.
- **Layout model:** Destination is `reader` or `history`; reader layout is `source` / `split` / `analysis` (desktop defaults to `split`, narrow screens to `source`). Sessions navigation lives on the left (drawer or pinned desktop sidebar).
- **Source grounding:** UTF-16 offsets verify original position first, then unique quote match; ambiguous matches never silently rebind. Unlocatable saved quotes remain readable with Show-in-source disabled.
- **Non-destructive actions:** Opening History or saved artifacts never triggers AI; changing analysis language affects only subsequent requests (including Retry); Retry creates a new output without overwriting earlier artifacts; thinking summaries default to collapsed and stay local.
- **Device-local view state:** Layout, split ratio, active detail, and paragraph-anchored scroll positions persist per user and document in localStorage (never synced to D1).
