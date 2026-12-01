# ChordDHT-Tracker — Runtime And Configuration

Scope: Wrangler bindings, build output, env vars. Parent index: `../../../AGENTS.md`.

- Root package `@chord-dht-tracker/monorepo`, pnpm workspaces (`apps/*`, `packages/*`).
- `apps/api/wrangler.template.jsonc` is the config template — copy to `wrangler.jsonc` per deployer; no committed `wrangler.jsonc`. `rexezuge prepare-wrangler` writes `wrangler.jsonc` from it; CD runs it with the repository variables `WRANGLER_JSONC` (full override), `WRANGLER_PATCH_JSON` (top-level patch) and `WRANGLER_VARS_PATCH_JSON` (vars patch), then `rexezuge init-secrets` creates the declared Secrets Store entries. A full `WRANGLER_JSONC` override must still declare every template binding (D1 `DB`, `NODE_RATE_LIMITER`, both secrets, the `CRON_TASKS` DO with its migration, the cron trigger).
- `apps/web/dist/` is served as Cloudflare Workers Assets (`assets.directory` in the template). `GET *` serves `SPA_HTML` only when `SERVE_SPA_FROM_WORKER=true` and the path is outside `/tracker/`; otherwise unknown paths return the 404 envelope so `/tracker/*` routes are never intercepted.
- Worker bindings: D1 `DB` (`chord-dht-tracker-db`), rate limiter `NODE_RATE_LIMITER` (10 req / 60 s per node ID), Secrets Store `CA_PUBLIC_KEY_BASE64` / `ADMIN_SECRET`, DO `CRON_TASKS` (`StaleCleanupWorker`), cron `0 * * * *` (hourly stale cleanup).
- `/tracker/*` requests run inside a D1 session (`createApiApp`'s `d1` option with the kit's `openSession` / `readBookmark` / `withBookmark`; `x-d1-bookmark` request/response header round-trip). Cron ticks go to the `global` instance of `CRON_TASKS` (the kit's default `cronInstanceName`).
- Stable-base liveness is on-demand from stored node `last_seen`/`status`; the Worker does not actively ping nodes.

## Required bindings (no defaults)

- `DB` — D1 database (`chord-dht-tracker-db`). Migrations in `migrations/`; apply with `pnpm run migrate:local` / `pnpm run migrate:remote`.
- `NODE_RATE_LIMITER` — Cloudflare rate limiter (`namespace_id: 1001`, 10 req / 60 s per node ID).
- `CA_PUBLIC_KEY_BASE64` — Secrets Store secret `chord-dht-tracker-ca-public-key` (base64url 32-byte Ed25519 CA key). When absent/empty, certificate fields are ignored and v1.0 behaviour is preserved.
- `ADMIN_SECRET` — Secrets Store secret `chord-dht-tracker-admin-secret` (shared admin token). When absent or `UNCONFIGURED`, admin auth is disabled.

## Optional vars (defaults in `ConfigurationDefaults.ts`)

| Var                         | Default | Description                                                                                                     |
| --------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- |
| `MAX_NODES`                 | `1000`  | Maximum anchor rows; evicts oldest by `last_seen` when exceeded                                                 |
| `STALE_THRESHOLD_SECONDS`   | `600`   | Seconds without heartbeat before a node counts as stale; must exceed slowest client interval (quiet mode 300 s) |
| `STALE_CLEANUP_AFTER_HOURS` | `24`    | Hours without heartbeat before hourly cleanup hard-deletes the row                                              |
| `MAX_VNODES_PER_ANCHOR`     | `8`     | Max inline vnodes per anchor registration; reported by `GET /tracker/policy`                                    |
| `MIN_ANCHOR_RATIO`          | `0.20`  | Minimum physical anchor ratio reported by `GET /tracker/policy`                                                 |
| `SERVE_SPA_FROM_WORKER`     | `false` | Serve the SPA from the Worker instead of Workers Assets                                                         |
| `STABLE_BASE_MEMBERS`       | `""`    | Comma-separated stable-base physical anchor HTTPS URIs for `GET /tracker/stable_base`                           |
| `STABLE_BASE_MIN_SIZE`      | `6`     | Minimum live stable-base anchor count; default matches `r=5` plus one                                           |

Add new env vars in `ConfigurationDefaults.ts` (+ an `AppConfiguration` method), not inline. Keep `packages/shared/src/constants/Tracker.ts` in sync.

## Dependency injection

- `AppConfiguration` (`backend-runtime/src/config/AppConfiguration.ts`) extends the kit's `AppConfiguration`: one method per setting, read through the kit's `EnvParser` from the env captured at construction. Prefer injecting it (or a structural subset) in new services; mock via constructor deps, not module mocks.
- `Container` and `Token` are `@rexezuge/runtime`'s: Factory + Singleton, `bind` / `bindValue` / `get`. `createRequestScope(env)` (`backend-services/src/composition`) wires DAOs and services once per request; resolve with `scope.get(Tokens.X)`. Never `new XService(env)` per call.
- Logging is the kit's `createLogger` (redacting by default); there is no local logger.

## Deploy notes (kit adoption)

- Repository dispatch type is `upstream-sync` (was `Upstream Sync` / `Upstream Sync Deployment`).
- Behaviour changes on `/tracker/*`: JSON-only mutations (`415`), 1 MiB body ceiling (`413`), no-store and security headers on every response, an `X-Request-Id`, validation failures as the kit's `400` envelope, a 5xx never carries its message, an untyped failure is `Type: InternalError`, a retryable D1 failure is `503` with `Retry-After` when the daily allowance is spent, an unknown `/tracker/*` GET is a JSON `404` even when the Worker hosts the SPA, and `/tracker/admin/verify` answers the kit's `401` without a valid token.
