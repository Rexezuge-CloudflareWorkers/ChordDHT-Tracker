import { defineUnitVitestConfig } from '@rexezuge/tooling/vitest';

/**
The unit suite's resolver and coverage floors.

Workspace aliases (`@chord-dht-tracker/<dir>` to `<dir>/src`) come from the manifest's `layers`, the
`cloudflare:*` modules resolve to the bundled stand-ins, and `@/` is `apps/api/src`. The floors are
this repo's number and match `quality.coverage` in `.rexezuge.jsonc`.
*/
export default defineUnitVitestConfig({
  scope: '@chord-dht-tracker',
  root: new URL('.', import.meta.url).href,
  thresholds: {
    statements: 96,
    branches: 90,
    functions: 94,
    lines: 96,
  },
});
