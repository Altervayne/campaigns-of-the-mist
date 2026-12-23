import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

// Minimal Vitest configuration for the additive drawer data layer (Phase 2).
//
// - `tsconfigPaths()`: resolves the `@/*` path alias from tsconfig (this config
//   file is used instead of vite.config.ts, so the app's alias is not inherited).
// - `resolve.alias`: the tests run with every feature; one that needs fewer mocks `@features` and
//   `@features/ui`. The longer alias comes first, as the shorter one matches it too.
// - `environment: 'node'`: the default is the lighter Node environment, sufficient for the
//   framework-agnostic lib/hook tests (Dexie runs on the IndexedDB global provided below). A
//   component test that needs a DOM opts into jsdom per-file via a `// @vitest-environment jsdom`
//   docblock pragma, so the node suite stays pure.
// - `setupFiles: ['fake-indexeddb/auto']`: installs an in-memory IndexedDB
//   implementation onto the global scope before any test runs, so Dexie has a
//   backing store without a browser.
// - `include`: every test under the five source roots, both extensions. A hook test that renders
//   needs `.tsx`, so per-root extension lists silently skip files - keep these globs extension-agnostic.
export default defineConfig({
   plugins: [tsconfigPaths()],
   resolve: {
      alias: {
         '@features/ui': fileURLToPath(new URL('./src/features/ui/full.ts', import.meta.url)),
         '@features': fileURLToPath(new URL('./src/features/full.ts', import.meta.url)),
      },
   },
   test: {
      environment: 'node',
      setupFiles: ['fake-indexeddb/auto'],
      include: ['src/{lib,hooks,components,pages,features}/**/*.test.{ts,tsx}'],
   },
});
