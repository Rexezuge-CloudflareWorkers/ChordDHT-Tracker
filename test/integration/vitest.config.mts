import { cloudflarePool, cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineIntegrationVitestConfig } from '@rexezuge/tooling/vitest-integration';
import type { Pool } from 'vitest/node';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const migrationsDir = fileURLToPath(new URL('../../migrations/', import.meta.url));
const migrationSql = readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => readFileSync(`${migrationsDir}${file}`, 'utf8'))
  .join('\n\n');

const wrangler = { configPath: './test/integration/wrangler.test.jsonc' };

/**
The workerd integration suite: the worker, D1 and the migrations, run by the Cloudflare pool.

Workspace aliases come from the kit factory. V8 coverage is not available under the pool (the sandbox exposes no
`node:inspector`), so there are no integration thresholds; run `pnpm run test:integration` without `--coverage`.
*/
export default defineIntegrationVitestConfig({
  scope: '@chord-dht-tracker',
  root: new URL('../../', import.meta.url).href,
  define: { __INTEGRATION_MIGRATION_SQL__: JSON.stringify(migrationSql) },
  plugins: [cloudflareTest({ wrangler })],
  // TODO(sdk): the factory types `pool` as vitest's `Pool`, but `cloudflarePool()` returns a `PoolRunnerInitializer`.
  pool: cloudflarePool({ wrangler }) as unknown as Pool,
  ssrNoExternal: ['hono', 'chanfana', '@chord-dht-tracker', '@rexezuge'],
});
