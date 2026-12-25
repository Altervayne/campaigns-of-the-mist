// Fails a build that holds anything of a feature it is meant to leave out, naming each file and what brings it in.
// `vite.config.ts` puts it in every build; `check-feature-graph.mjs` runs it on each reduced one.
//
// The graph is Rollup's own, read after the TypeScript transform, so a type-only import does not count. It does not
// show everything a build writes: a worker is bundled apart, so the same reading runs inside each one, and a file
// reached through `new URL()` is found among the emitted ones. A worker ships as soon as the module that starts it is
// in the graph, even when nothing of that module is left after tree-shaking.

import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { normalizePath } from 'vite';
import { ROOT, absentFeatures, featureOf, featureOfLibrary } from './gated-features.mjs';

const root = normalizePath(ROOT);

/** A module's path from the repository, its query dropped. A library is known by its name alone. */
function toPath(id) {
   const path = normalizePath(id).split('?')[0];
   const inLibrary = path.split('/node_modules/').pop();
   if (inLibrary !== path) return inLibrary.split('/').slice(0, inLibrary.startsWith('@') ? 2 : 1).join('/');
   return path.startsWith(root) ? path.slice(root.length) : null;
}

const isSource = (path) => path.startsWith('src/');
const ownerOf = (path) => (isSource(path) ? featureOf(path) : featureOfLibrary(path));

/**
 * The guard of a build whose features are those of `src/features/<list>.ts`. It adds itself to the workers too.
 *
 * @param {string} list
 * @returns {import('vite').Plugin}
 */
export function featureGuard(list) {
   const absent = absentFeatures(list);
   /** Each thing that should not be there, with what imports it. */
   const leftovers = new Map();
   const isLeftover = (path) => absent.includes(ownerOf(path));

   function collect(context, bundle) {
      for (const id of context.getModuleIds()) {
         const path = toPath(id);
         if (!path || !isLeftover(path)) continue;
         const { importers, dynamicImporters } = context.getModuleInfo(id);
         const from = leftovers.get(path) ?? new Set();
         for (const importer of [...importers, ...dynamicImporters].map(toPath)) {
            if (importer && isSource(importer) && !isLeftover(importer)) from.add(importer);
         }
         leftovers.set(path, from);
      }
      for (const { type, originalFileNames } of Object.values(bundle)) {
         if (type !== 'asset') continue;
         for (const path of originalFileNames.map((name) => toPath(join(ROOT, name)))) {
            if (path && isLeftover(path) && !leftovers.has(path)) leftovers.set(path, new Set());
         }
      }
   }

   /** Fills in what no import shows: the source files of the build that name the file. */
   function findMentions(context) {
      const unexplained = [...leftovers].filter(([, from]) => from.size === 0);
      if (unexplained.length === 0) return;
      const sources = [...new Set([...context.getModuleIds()].map(toPath))].filter((path) => path && isSource(path) && !isLeftover(path));
      for (const source of sources) {
         const text = readFileSync(join(ROOT, source), 'utf8');
         for (const [path, from] of unexplained) {
            const name = basename(path);
            if ([`/${name}'`, `/${name}"`, `/${name}?`, `'${path}/`, `"${path}/`].some((mention) => text.includes(mention))) from.add(source);
         }
      }
   }

   /** The leftovers with what imports them. The ones only their own feature imports are counted when others explain them. */
   function describe() {
      const sorted = [...leftovers].sort(([a], [b]) => (a < b ? -1 : 1));
      const reached = sorted.filter(([, from]) => from.size > 0);
      const rest = sorted.length - reached.length;
      return [
         ...(reached.length ? reached : sorted).flatMap(([path, from]) => [`   ${path} (${ownerOf(path)})`, ...[...from].sort().map((file) => `      <- ${file}`)]),
         ...(reached.length && rest ? [`   and ${rest} more these bring in`] : []),
      ].join('\n');
   }

   const workerGuard = {
      name: 'feature-guard-worker',
      generateBundle(_options, bundle) { collect(this, bundle); },
   };

   return {
      name: 'feature-guard',
      apply: 'build',
      config: () => ({ worker: { plugins: () => [workerGuard] } }),
      // Workers are bundled while the modules that start them are read, so this runs after them all.
      generateBundle(_options, bundle) {
         if (absent.length === 0) return;
         collect(this, bundle);
         findMentions(this);
         if (leftovers.size) {
            this.error(`This build has no ${absent.join(' and no ')}, but holds:\n${describe()}`);
         }
         console.log(`feature check: built without ${absent.join(' and ')}, nothing of theirs is left`);
      },
   };
}
