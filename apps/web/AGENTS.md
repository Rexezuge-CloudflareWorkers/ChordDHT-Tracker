# ChordDHT-Tracker — Web SPA

Scope: `apps/web/**`. Parent index: `../../AGENTS.md`.

Vite React dashboard served as Cloudflare Workers Assets (`apps/web/dist/`). Root component `src/SpaApp.tsx` (composition only — data lives in hooks/context).

- `src/api.ts` — the typed tracker client: `createContractClient(trackerContract, { baseUrl: '' })` plus `authHeaders(token)` (the admin token is sent per call as a bearer header and lives in memory only).
- `src/services/` — thin functions over the client (`nodesService`, `statsService`, `regionsService`, `adminService`, barrel `index.ts`). `verifyAdmin` is `false` on 401/403 and throws on anything else, so an outage is not reported as a wrong password.
- `src/types.ts` — response types derived from the contract (`TrackerNodeRecord` is the contract's `TrackerNode`).
- `src/hooks/useTrackerData.ts` — polling (`GET /tracker/nodes` + `GET /tracker/stats` on `REFRESH_INTERVAL_MS`, default 5 s; `GET /tracker/regions` in admin mode), admin session, region filter, pause/resume.
- `src/adapters/nodeAdapter.ts` — pure view mapping (`toVisibleNodes` masking rule, `toAccessibleNodes`, `computeStaleCutoff`).
- `src/contexts/TrackerContext.tsx` — auth slice (`isAdmin`, `login`, `logout`; `useTrackerAuth()`).
- `src/components/`: `RingVisualization.tsx` (SVG ring plot by SHA-1 angle, color-coded by status), `NodeTable.tsx` (sortable list), `StatsPanel.tsx`, `NodeDetailPanel.tsx` (per-node ring-state drawer), `LoginModal.tsx` (admin `ADMIN_SECRET` entry), `LanguagePicker.tsx` (the kit `LanguageSelector` over `useSpaLanguage`), `ring/` (canvas/topology helpers).
- `src/i18n.ts` — `createSpaI18n` (en eager, de lazy per chunk); `main.tsx` renders after `spaI18n.ready`. Locale files in `src/locales/{en,de}/translation.json`; `pnpm run validate:locales` checks parity.
- `main.tsx` registers `configureClassMerge(twMerge)`; `src/globals.css` imports `@rexezuge/web/styles.css` (the kit's tokens and `@source`). The dashboard's own panels keep their Tailwind gray classes.
- `vite.config.ts` — `defineWebViteConfig` (dev proxy `/tracker` to the local worker; embeds the built shell in `apps/api/src/generated/spa-shell.ts`).
- Tests: `test/web/**` under `vitest.web.config.mts` (jsdom). The ring canvas and node panels are drawing code and are not in the coverage `include`.

- Admin login unlocks full node data, region filter, and masked detail-panel fields. There is no `/user/me`, so the kit's `CurrentUserGate` does not apply.
- Pause/Resume halts auto-refresh without reload.
- Build with `pnpm --filter @chord-dht-tracker/web build`; `rexezuge spa-shell verify` checks the embedded shell.
