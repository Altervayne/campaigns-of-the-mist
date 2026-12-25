import { fileURLToPath } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import { absentFeatures, listGatedTests } from './scripts/gated-features.mjs';

// The modes that test a reduced version. Any other one has every feature.
const FEATURE_MODES = ['web', 'core'];

const listOf = (mode: string) => FEATURE_MODES.includes(mode) ? mode : 'full';

const featureList = (folder: string, mode: string) => fileURLToPath(new URL(`${folder}/${listOf(mode)}.ts`, import.meta.url));

// Minimal Vitest configuration for the additive drawer data layer (Phase 2).
//
// - `tsconfigPaths()`: resolves the `@/*` path alias from tsconfig (this config
//   file is used instead of vite.config.ts, so the app's alias is not inherited).
// - `resolve.alias`: the tests run with every feature, or with those of the version named by `--mode web` or
//   `--mode core`; one that needs other features mocks `@features` and `@features/ui`. The longer alias comes
//   first, as the shorter one matches it too.
// - `exclude`: the tests of the features the version leaves out.
// - `environment: 'node'`: the default is the lighter Node environment, sufficient for the
//   framework-agnostic lib/hook tests (Dexie runs on the IndexedDB global provided below). A
//   component test that needs a DOM opts into jsdom per-file via a `// @vitest-environment jsdom`
//   docblock pragma, so the node suite stays pure.
// - `setupFiles: ['fake-indexeddb/auto']`: installs an in-memory IndexedDB
//   implementation onto the global scope before any test runs, so Dexie has a
//   backing store without a browser.
// - `include`: every test under the five source roots, both extensions. A hook test that renders
//   needs `.tsx`, so per-root extension lists silently skip files - keep these globs extension-agnostic.
export default defineConfig(({ mode }) => ({
   plugins: [tsconfigPaths()],
   resolve: {
      alias: {
         '@features/ui': featureList('./src/features/ui', mode),
         '@features': featureList('./src/features', mode),
      },
   },
   test: {
      environment: 'node',
      setupFiles: ['fake-indexeddb/auto'],
      include: ['src/{lib,hooks,components,pages,features}/**/*.test.{ts,tsx}'],
      exclude: [...configDefaults.exclude, ...listGatedTests(absentFeatures(listOf(mode)))],
   },
}));
