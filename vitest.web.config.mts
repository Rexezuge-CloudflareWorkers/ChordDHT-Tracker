import react from '@vitejs/plugin-react';
import { defineWebVitestConfig } from '@rexezuge/tooling/vitest-web';

/**
 * The SPA suite: jsdom and React, with its own coverage directory.
 *
 * Covered: the typed tracker client and its services, the admin login, the language picker and the i18n bootstrap, the
 * parts of the dashboard that talk to the API or to the visitor. The ring canvas and the node panels are drawing code
 * (canvas 2D, layout measurement) that jsdom cannot run, so they stay out of the coverage `include`.
 */
export default defineWebVitestConfig({
  scope: '@chord-dht-tracker',
  plugins: [react()],
  root: new URL('.', import.meta.url).href,
  setupFiles: ['test/web/setup.ts'],
  coverageInclude: [
    'apps/web/src/api.ts',
    'apps/web/src/i18n.ts',
    'apps/web/src/services/**/*.ts',
    'apps/web/src/components/LoginModal.tsx',
    'apps/web/src/components/LanguagePicker.tsx',
  ],
  thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
});
