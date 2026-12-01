# AGENTS.md

Guidance for agents working in ChordDHT-Tracker. This is the global index — follow the links to scoped sub-guides before working in an area.

## Overview

ChordDHT-Tracker is a Cloudflare Worker API that tracks nodes in a Chord DHT (Distributed Hash Table) ring, with a Vite React management UI in a pnpm workspace (`@chord-dht-tracker/monorepo`, `packageManager: pnpm@11.2.2`, workspaces `apps/*` + `packages/*`). The API provides endpoints for node registration, heartbeats, seed discovery, ring statistics, vnode policy, and v5.0 stable-base monitoring.

- **Core**: `apps/api` serves the tracker API (the kit's `createApiApp` over the shared `@chord-dht-tracker/contracts`) and the SPA shell; hourly stale cleanup runs via the `CRON_TASKS` DO (a kit `CronTasksDurableObject` named `StaleCleanupWorker`, tasks in a kit `TaskRegistry` in `apps/background`) — see `apps/api/AGENTS.md` and `apps/background/AGENTS.md`.
- **Composition**: per-request DI via `createRequestScope(env)` (`Container` + `Tokens`) from `@chord-dht-tracker/backend-services/composition`; never `new XService(env)` in new code. See `docs/agents/runtime/AGENTS.md`.
- **Packages**: `packages/shared` (constants, models, request schemas), `packages/contracts` (the HTTP contract shared with the SPA), `packages/backend-runtime` (`AppConfiguration` over the kit's), `packages/backend-data` (DAOs on the kit's `BaseDAO`, Ed25519 crypto), `packages/backend-services` (domain services + composition root). Errors come from `@rexezuge/errors`. See Index below.

## Cloudflare Documentation

STOP. Cloudflare Workers APIs, limits, and product behavior change frequently. Before any Workers, KV, R2, D1, Durable Objects, Queues, Vectorize, Workers AI, or Agents SDK task, retrieve current official documentation.

- Workers docs: https://developers.cloudflare.com/workers/
- Cloudflare MCP docs: https://docs.mcp.cloudflare.com/mcp
- Node.js compatibility: https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- Worker errors: https://developers.cloudflare.com/workers/observability/errors/

For limits and quotas, retrieve the product's current `/platform/limits/` page, for example `/workers/platform/limits/`.

Retrieve API references and limits from the relevant product docs:

- `/workers/`
- `/d1/`

Error-specific guidance:

- Error 1102 means CPU or memory was exceeded; retrieve current limits from `/workers/platform/limits/`.
- For any other Worker error, use the current Worker errors docs.

## Commands

Plain `pnpm` is canonical (CI uses the `.github/actions/setup-env` composite: `pnpm/action-setup@v4` + `actions/setup-node@v4` Node 24 + `pnpm install` via `retry-step`). No `source ~/.customrc`, no `volta run` prefix.

```bash
pnpm install
pnpm run checks:fast   # typecheck + lint + format:check + god-files + migrations verify + locales + spa-shell verify
pnpm run test:coverage # unit suite with the coverage floor
pnpm run test:web:coverage # SPA suite (jsdom)
pnpm run test:integration  # workerd suite; run it file by file on a small machine
pnpm run typecheck   # pnpm -r typecheck + root tsc (test/ has its own tsconfig)
pnpm run build       # pnpm -r build; only @chord-dht-tracker/web has a build script
pnpm run lint        # eslint --fix --quiet .
pnpm run dev
pnpm run prepare-config  # rexezuge prepare-wrangler: wrangler.template.jsonc to wrangler.jsonc
pnpm run deploy:dry-run
pnpm run migrate:local    # local D1
pnpm run migrate:remote   # production D1
pnpm exec rexezuge doctor  # conformance against the family manifest
```

Notes: `wrangler.template.jsonc` is the config template — `rexezuge prepare-wrangler` writes `wrangler.jsonc` from it (no committed `wrangler.jsonc`; see `docs/agents/runtime/AGENTS.md`). The god-file guard is `rexezuge god-files` (soft 300 / hard 400 LOC, strict in CI).

Cloudflare command equivalents:

| Command               | Purpose                   |
| --------------------- | ------------------------- |
| `npx wrangler dev`    | Local Worker development  |
| `npx wrangler deploy` | Deploy to Cloudflare      |
| `npx wrangler types`  | Generate TypeScript types |

Run `pnpm run typegen` after changing bindings in Wrangler config.

## Architecture

- `apps/api/src/index.ts` exports the default Cloudflare Worker fetch handler using `ChordDHTTrackerWorker`.
- `apps/api/src/workers/ChordDHTTrackerWorker.ts` builds the app with `createApiApp` (hardening, D1 bookmarks for `/tracker/*`, the `/tracker/admin/*` auth surface, `registerContract(trackerContract, …)`, the optional SPA shell) and forwards cron ticks to the `CRON_TASKS` DO through `cronTasksNamespace`.
- `apps/api/src/handlers/` holds the endpoint logic as plain functions (`nodes.ts`, `tracker.ts`, `crl.ts`, `support.ts`); the worker maps each contract endpoint to one of them. The routes, schemas and OpenAPI document come from `packages/contracts`.
- Domain logic lives in packages: Web Crypto (cert/CRL verify, admin auth, URI normalise + SHA-1) in `packages/backend-services/src/auth/`; D1 access in `packages/backend-data/src/dao/`; domain types in `packages/shared/src/model/` (`TrackerNodeRecord`, `PublicTrackerNodeRecord`, `NodeInfo`, `HeartbeatBody`, `Certificate`).
- v5.0 stable-base liveness is on-demand from stored node `last_seen`/`status` (`StableBaseService`); the Worker does not actively ping nodes.
- `apps/api/src/generated/spa-shell.ts` — auto-generated SPA shell stub (written by `rexezuge spa-shell ensure` in `postinstall`, replaced by the web build).
- `apps/web/` contains the Vite React SPA dashboard.
- `migrations/` contains D1 migrations and `migrations.lock.json` (`pnpm run migrations:lock` after adding one).
- `test/` contains Vitest suites (`test/web` is the SPA half, `test/integration` the workerd half).

## Endpoints And Contracts

Every endpoint is declared once in `packages/contracts/src/contract.ts` (`trackerContract`); the Worker registers it with `registerContract` and the SPA calls it with `createContractClient`. Add an endpoint there, add its handler in `apps/api/src/handlers/`, and map it in the worker. A path with a literal segment (`/tracker/nodes/seeds`) must be declared before its `:param` sibling.

## API Routes

- `GET /tracker/health` — Worker uptime and status
- `GET /tracker/stats` — Ring-level aggregate statistics
- `POST /tracker/nodes` — Register a node (anchor or vnode); v4.0: accepts optional `vnodes[]` array in body and `anchor_id`/`vnode_proof` for individual vnode registration; validates VNodeProof signatures
- `GET /tracker/policy` — Return vnode policy (`max_vnodes_per_anchor`, `min_anchor_ratio`)
- `GET /tracker/stable_base` — Return configured stable-base member liveness, degraded status, and emergency threshold; uses `STABLE_BASE_MEMBERS`, `STABLE_BASE_MIN_SIZE`, and `STALE_THRESHOLD_SECONDS`
- `GET /tracker/nodes` — List all nodes (paginated, optional status/region filter); full data requires admin token
- `GET /tracker/nodes/seeds` — Get random seed nodes for bootstrapping
- `GET /tracker/nodes/:node_id` — Get a specific node record
- `DELETE /tracker/nodes/:node_id` — Deregister a node
- `POST /tracker/nodes/:node_id/heartbeat` — Update node liveness and ring state
- `GET /tracker/crl` — Fetch the current Certificate Revocation List (v2.0)
- `POST /tracker/crl` — Upload a new CA-signed CRL (v2.0)
- `GET /tracker/regions` — List known regions and node counts (v3.0)
- `GET /tracker/geo` — Return request geolocation (`region`/`country` from Cloudflare, `cf-ipcountry` fallback)
- `GET /tracker/admin/verify` — Verify admin token validity

`GET /tracker/nodes` and `GET /tracker/nodes/:node_id` mask all fields except `node_id` for unauthenticated requests. Pass `Authorization: Bearer <ADMIN_SECRET>` to receive full records.

Errors use the `{ Exception: { Type, Message } }` envelope with the error's own status code (`BadRequest` 400, `Unauthorized` 401, `NotFound` 404, `Conflict` 409, `UnsupportedMediaType` 415, `PayloadTooLarge` 413, `RateLimited` 429, `ServiceUnavailable` 503, `DatabaseError` / `InternalError` 500). A 5xx never carries its own message; a retryable D1 failure is a 503.

## Node IDs

Node IDs must be 40-character lowercase hexadecimal strings (SHA-1 hash). The regex is `/^[0-9a-f]{40}$/`.

## Build And Runtime Notes

- The root package is `@chord-dht-tracker/monorepo` and uses pnpm workspaces.
- `apps/api/wrangler.template.jsonc` is the Worker config template. Keep bindings and generated types in sync.
- Current Worker bindings:
  - D1: `DB`
  - Rate limiter: `NODE_RATE_LIMITER` (10 req / 60 s per node ID)
  - Secrets Store: `CA_PUBLIC_KEY_BASE64` (Ed25519 CA public key, base64url), `ADMIN_SECRET` (shared admin token)
  - Vars: `MAX_NODES`, `STALE_THRESHOLD_SECONDS`, `MAX_VNODES_PER_ANCHOR`, `MIN_ANCHOR_RATIO`, `SERVE_SPA_FROM_WORKER`, `STABLE_BASE_MEMBERS`, `STABLE_BASE_MIN_SIZE`
- The web app (`apps/web/dist/`) is served as static assets via Cloudflare Workers Assets.
- Apply migrations with `pnpm run migrate:local` (local D1) or `pnpm run migrate:remote` (production D1).

## Index

| Area                                             | Guide                                                    |
| ------------------------------------------------ | -------------------------------------------------------- |
| API worker, auth, routes                         | `apps/api/AGENTS.md`                                     |
| Background worker, cron tasks                    | `apps/background/AGENTS.md`                              |
| Web SPA, dashboard                               | `apps/web/AGENTS.md`                                     |
| HTTP contracts (shared with the SPA)             | `packages/contracts/AGENTS.md`                           |
| DI, config, bindings                             | `packages/backend-runtime/AGENTS.md`                     |
| Shared constants, models, schemas, utils         | `packages/shared/AGENTS.md`                              |
| Bindings, wrangler, env vars                     | `docs/agents/runtime/AGENTS.md`                          |
| DI composition, AppConfiguration, request scopes | `docs/agents/runtime/AGENTS.md` (§ Dependency injection) |
| Tests, thresholds, mock patterns                 | `docs/agents/testing/AGENTS.md`                          |

## Keeping AGENTS.md Current

Update the scoped sub-guide as part of any change that adds, removes, or renames (update this index only when adding a new guide or top-level feature):

- Routes → `apps/api/AGENTS.md`
- Cron tasks/phases → `apps/background/AGENTS.md` (`src/scheduled/`; `TaskRegistry.ts`, add tasks there, not in the worker)
- Web UI → `apps/web/AGENTS.md`
- Contracts / endpoints → `packages/contracts/AGENTS.md` + `apps/api/AGENTS.md`
- DI, config, env vars, bindings → `docs/agents/runtime/AGENTS.md` + `packages/backend-runtime/AGENTS.md`
- Shared constants/models/schemas/utils → `packages/shared/AGENTS.md`
- Tests, thresholds, mocks → `docs/agents/testing/AGENTS.md`

## SDK conventions

This repo follows the family SDK: [design charter](https://github.com/Rexezuge-CloudflareWorkers/SDK/blob/main/docs/design-charter.md) and [conventions](https://github.com/Rexezuge-CloudflareWorkers/SDK/blob/main/docs/conventions.md). `.rexezuge.jsonc` is the manifest (features, layers, coverage floor); `pnpm exec rexezuge doctor` checks the repo against it. CI, CD, the version update and the upstream sync are thin callers of the SDK's reusable workflows (repository dispatch type `upstream-sync`); `backup-main.yml` is a hand-kept caller because it is secrets-gated. `// TODO(sdk): …` marks a workaround for an SDK gap.

The Worker is the kit's `createApiApp` (`apps/api/src/workers/ChordDHTTrackerWorker.ts`). Its choices are security decisions worth knowing before changing them:

- **There is no cookie and no Cloudflare Access surface.** DHT nodes are non-browser clients that call `/tracker/*` with no credentials; registration may carry a CA-signed certificate (verified by the service) and a CRL upload is accepted only with a valid CA signature. The dashboard unlocks full node data with `Authorization: Bearer <ADMIN_SECRET>`, held in memory by the SPA. Nothing is ambient, so the kit's origin guard (default scope `/user/*`, which this Worker does not serve) has nothing to defend and is left at its default; nodes send no `Origin`.
- **`/tracker/admin/*` is fail-closed** through `apiKeyAuth` over `AuthService.isAdmin` (constant-time, `UNCONFIGURED` never accepted). The list and detail endpoints are public and mask every field but `node_id` unless the header is valid.
- **Guards on `/tracker/*`:** JSON-only mutations (`415`; a body-less mutation must declare `Content-Length: 0`), a 1 MiB body ceiling (`413`), the kit method list. No guard is disabled or excluded anywhere.
- **Responses:** every `/tracker/` response is `Cache-Control: no-store`; security headers and an `X-Request-Id` are on every response; CSP is the kit's strict default (`script-src 'self'`). There is no CORS: browsers reach the tracker same-origin (the Pages proxy forwards `/tracker/*`).
- **Known gap, not changed by the adoption:** `DELETE /tracker/nodes/:node_id` has no authentication (any caller can deregister any node; the node re-registers on its next heartbeat). Closing it needs a node-signed request and a client change.
- **Logging** goes through the kit (`createLogger` and the request logger); redaction is the kit default and no node secret or token is logged.
- **No application-level encryption exists to converge.** No column holds a secret, so there is no `EncryptedDAO` use. Adding at-rest encryption would be a new feature, not an adoption.
- **Cron:** `StaleNodeCleanupTask` is a kit `AbstractScheduledTask`, not an `AbstractPruningTask` (it deletes from two tables, then orphans, then recounts). The repo records no run history, so there is no `BackgroundTaskRunDAO` and no `background_task_runs` table.
- **Web:** `CurrentUserGate` / `useCurrentUser` do not apply (there is no `/user/me`; the dashboard is public with an optional admin token).
