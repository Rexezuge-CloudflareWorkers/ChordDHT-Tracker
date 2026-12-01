import { defineRepoLintConfig } from '@rexezuge/tooling/eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * The repo's lint rules are `@rexezuge/tooling`'s: the converged rule table, the layer boundaries from the
 * `.rexezuge.jsonc` manifest, and the strict `http` rules for `apps/api`.
 */
export default tseslint.config(
  { ignores: ['worker-configuration.d.ts', 'apps/web/dist/**', 'apps/api/src/generated/**', 'coverage/**', 'coverage-spa/**'] },
  defineRepoLintConfig({ scope: '@chord-dht-tracker' }),

  // React hooks, for the SPA. The kit does not ship the plugin (it would stop being dependency-free).
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs['recommended-latest'].rules,
  },
);
