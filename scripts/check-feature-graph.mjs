// Lists what keeps an absent feature in a build: each of its modules still in the graph, with the shared files that
// import it. Report only: a finding never fails the run, only a build that does not complete does.
//
//   node scripts/check-feature-graph.mjs [mode...]     without a mode, `web` then `core`
//
// The graph is Rollup's own, read after the TypeScript transform, so a type-only import does not count. Bytes are
// what is left of a module after tree-shaking, before minification. Workers are built apart from the graph and
// libraries are not listed.

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, normalizePath } from 'vite';
import { FEATURE_DEFINITIONS, ROOT, featureOf } from './gated-features.mjs';

const root = normalizePath(ROOT);

/** The module's path from the repository, or `null` for a library or a virtual module. A query is dropped. */
function toSourcePath(id) {
   const path = normalizePath(id).split('?')[0];
   return path.startsWith(`${root}src/`) ? path.slice(root.length) : null;
}

const toSourcePaths = (ids) => ids.map(toSourcePath).filter((path) => path !== null);

/** Builds `mode` and returns its source modules: path -> who imports it, who loads it lazily, and its bytes. */
async function readGraph(mode) {
   const modules = new Map();
   const collector = {
      name: 'collect-feature-graph',
      generateBundle(_options, bundle) {
         const bytes = new Map();
         for (const chunk of Object.values(bundle)) {
            if (chunk.type !== 'chunk') continue;
            for (const [id, { renderedLength }] of Object.entries(chunk.modules)) bytes.set(id, renderedLength);
         }
         for (const id of this.getModuleIds()) {
            const path = toSourcePath(id);
            if (!path) continue;
            const { importers, dynamicImporters } = this.getModuleInfo(id);
            modules.set(path, { importers: toSourcePaths(importers), lazyImporters: toSourcePaths(dynamicImporters), bytes: bytes.get(id) ?? 0 });
         }
      },
   };
   // The service worker is written even when the bundle is not, so the output folder must not be `dist`.
   const outDir = mkdtempSync(join(tmpdir(), 'feature-graph-'));
   try {
      await build({ root: ROOT, mode, logLevel: 'error', plugins: [collector], build: { outDir, write: false, emptyOutDir: false } });
   } finally {
      rmSync(outDir, { recursive: true, force: true });
   }
   return modules;
}

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

function report(mode, modules) {
   const absent = FEATURE_DEFINITIONS.filter(({ definition }) => !modules.has(definition)).map(({ name }) => name);
   console.log(`feature graph, mode ${mode}: ${absent.length ? `built without ${absent.join(' and ')}` : 'every feature is present'}`);

   const isShared = (path) => !absent.includes(featureOf(path));
   const reached = new Map();
   for (const name of absent) {
      const left = [...modules].filter(([path]) => featureOf(path) === name).sort(([a], [b]) => byText(a, b));
      console.log(`\n${name}: ${count(left.length, 'module')} still in the build, ${sum(left.map(([, { bytes }]) => bytes))} bytes`);
      for (const [path, { importers, lazyImporters, bytes }] of left) {
         console.log(`   ${path} (${bytes} bytes)`);
         const shared = [
            ...importers.filter(isShared).map((importer) => [importer, '']),
            ...lazyImporters.filter(isShared).map((importer) => [importer, ' (lazy)']),
         ].sort(([a], [b]) => byText(a, b));
         for (const [importer, suffix] of shared) {
            console.log(`      <- ${importer}${suffix}`);
            reached.set(importer, [...(reached.get(importer) ?? []), path]);
         }
         if (shared.length === 0) console.log('      <- only its own feature');
      }
   }

   if (absent.length) console.log(`\n${count(reached.size, 'shared file')} importing them:`);
   for (const [importer, paths] of [...reached].sort(([a], [b]) => byText(a, b))) console.log(`   ${importer} (${paths.length})`);
}

const modes = process.argv.slice(2);
for (const [index, mode] of (modes.length ? modes : ['web', 'core']).entries()) {
   if (index > 0) console.log('');
   report(mode, await readGraph(mode));
}
