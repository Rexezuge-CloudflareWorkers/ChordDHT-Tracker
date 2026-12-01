import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineWebViteConfig } from '@rexezuge/tooling/vite';

/**
 * The SPA build. The plugin list, the dev proxy and the step that embeds the built shell in the API Worker
 * (`SERVE_SPA_FROM_WORKER`) come from `@rexezuge/tooling`; `root` and `distIndex` are URLs so the factory resolves
 * them against this file rather than the package's cwd.
 */
const config = defineWebViteConfig({
  plugins: [react(), tailwindcss()],
  proxy: {
    '/tracker': { target: 'http://localhost:8787', changeOrigin: true },
  },
  spaShell: {
    path: 'apps/api/src/generated/spa-shell.ts',
    root: new URL('../../', import.meta.url),
    distIndex: new URL('dist/index.html', import.meta.url),
  },
});

export default {
  ...config,
  build: {
    ...config.build,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
  },
};
