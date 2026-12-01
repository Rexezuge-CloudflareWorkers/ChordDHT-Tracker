# ChordDHT-Tracker — Testing

Scope: unit + integration tests. Parent index: `../../../AGENTS.md`.

Current thresholds (`vitest.config.mts` and `quality.coverage` in `.rexezuge.jsonc`): **statements 96 / branches 90 / functions 94 / lines 96** for the unit suite (raised from 88.5 / 76.5 / 90.5 / 89.5, never lowered). The SPA suite (`vitest.web.config.mts`) has 100% floors over the files it includes (`api.ts`, `i18n.ts`, `services/**`, `LoginModal.tsx`, `LanguagePicker.tsx`). Both configs are `@rexezuge/tooling` factories: workspace aliases come from the manifest layers, `cloudflare:*` resolves to the kit's stand-ins (`test/mocks/cloudflare-workers.ts` re-exports `@rexezuge/testing`).

- Unit: `pnpm run test` (`vitest run`, excludes `test/integration/**` and `test/web/**`).
- Coverage gate: `pnpm run test:coverage` — the CI `test` job fails below thresholds.
- SPA: `pnpm run test:web` / `test:web:coverage` (jsdom, React Testing Library; CI `web-tests` job).
- Integration: `pnpm run test:integration` (`vitest run --config test/integration/vitest.config.mts`, `defineIntegrationVitestConfig` + `@cloudflare/vitest-pool-workers`; no V8 coverage under the pool, so no thresholds). 21 files in `api/` + `dao/` sharing `helpers/setup.ts` (migrations + secrets-store keys + `SELF` request helpers + real-crypto factories; cert `node_id` values must equal `uriNodeId(uri)`); `helpers/migrations.ts` applies the migration bundle with the kit's `executableStatements`. `wrangler.test.jsonc` pins 7 `STABLE_BASE_MEMBERS` (`https://stable-0..6.example`, min-size 6). On a small machine run the files one at a time.
- God-file guard: `rexezuge god-files` (soft 300 / hard 400 LOC; CI runs it as a gate). Migrations: `rexezuge migrations verify` (lock in `migrations/migrations.lock.json`).
- Typecheck: `test/tsconfig.json` has path aliases for every workspace package; `tsc --noEmit -p test/tsconfig.json`.

**Covered** (test files in `test/`): the worker end to end (`endpoints/*` call `ChordDHTTrackerWorker.fetch`, including `apiApp` for the kit guards, headers, error boundary, SPA hosting and the admin surface), the handlers' error mapping (`nodesPostMapping`), services, DAOs, composition (`di/requestScope`, `di/errorEnvelope`), cron (`cron/staleCleanup`, `workers/cronTasksWorker` for the kit run guard and expiry, `workers/staleCleanupWorker`, `workers/scheduledForwarding`) and the SPA (`test/web`). Integration (`test/integration/api/`, `test/integration/dao/`): the endpoint files plus `stable-base-members`, `vnode-policy-enforcement`, `crl-enforcement`, `d1-session-bookmark`, `error-envelope` and `dao/scheduled-forwarding` (DO prune, 24h boundary, idempotency). Mocks in `test/mocks/` (`d1.ts` incl. `withSession`/`getBookmark`, `env.ts`, `cloudflare-workers.ts`).

**Error-shape contract**: route errors use the `{ Exception: { Type, Message } }` envelope (`BadRequest` 400, `Unauthorized` 401, `NotFound` 404, `Conflict` 409, `RateLimited` 429, `ServiceUnavailable` 503, `DatabaseError` / `InternalError` 500). Assert `body.Exception.Type`, not legacy `body.error.code`.

**Mock patterns**:

- DAO/D1 tests: `createMockDb()`-style stubs returning `prepare().bind().run/first/all` chains with shared `vi.fn()` refs (`run` resolves `{ success: true, meta }`).
- Services with env: inject `AppConfiguration` doubles via constructor — do not module-mock env parsing.
- Crypto: stub Web Crypto (`crypto.subtle`) Ed25519 paths rather than real key generation where timing matters.
- External time: pass the clock value in (`runCleanup(nowMs)`, `getStats(date)`) rather than reading `Date.now()` in new code.
- A mutation sent through the worker needs `Content-Type: application/json`, or `Content-Length: 0` when it has no body (the kit's content-type guard).
- Use `vi.hoisted()` for mocks referenced across `vi.mock` factories.
- `beforeEach` + `vi.clearAllMocks()` resets call counts.
