# ChordDHT-Tracker — Contracts

Scope: `packages/contracts/**`. Parent index: `../../AGENTS.md`.

`@chord-dht-tracker/contracts` is the HTTP contract shared by the Worker (`registerContract`) and the dashboard (`createContractClient`). It holds zod schemas and `@rexezuge/contracts` definitions only, so it loads in both a Worker and a browser (manifest layer `contracts`, may import `shared`).

- `src/contract.ts` — `trackerContract`: all 15 `/tracker/*` endpoints. Every endpoint is `auth: 'public'` except `adminVerify` (`'apiKey'`, the bearer admin token). Declare a literal path before its `:param` sibling.
- `src/schemas.ts` — the response schemas (every node field except `node_id` is nullable because a guest sees them masked) and the derived types the SPA imports.
- Request bodies and queries come from `@chord-dht-tracker/shared/schema`.
- The Worker does not validate responses; the schemas document them at `/docs` and type the client.
- All endpoints are converted, so there is no `docs/agents/contracts-todo.md`.
