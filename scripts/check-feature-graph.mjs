// Builds each reduced version of the app in memory and fails when one holds anything of a feature it leaves out: its
// modules, its workers or a library only it uses. The reading is `feature-guard.mjs`, which every build runs; this
// adds the versions that are never shipped, and a check that the list of libraries is complete.
//
//   node scripts/check-feature-graph.mjs [mode...]     without a mode, `web` then `core`

import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { ROOT, featureOf, featureOfLibrary } from './gated-features.mjs';

/** Builds `mode` without writing it. Returns what is wrong with it, or `null`. */
async function check(mode) {
   // The service worker is written even when the bundle is not, so the output folder must not be a real one.
   const outDir = mkdtempSync(join(tmpdir(), 'feature-graph-'));
   try {
      await build({ root: ROOT, mode, logLevel: 'silent', build: { outDir, write: false, emptyOutDir: false } });
      return null;
   } catch (error) {
      return error instanceof Error ? error.message : String(error);
   } finally {
      rmSync(outDir, { recursive: true, force: true });
   }
}

/** The libraries only one feature uses and that `gated-features.mjs` does not list, with that feature. */
function findUnlistedLibraries() {
   const users = new Map();
   for (const entry of readdirSync(join(ROOT, 'src'), { recursive: true })) {
      const path = `src/${entry.replaceAll('\\', '/')}`;
      if (!/(?<!\.test)\.tsx?$/.test(path)) continue;
      for (const [, specifier] of readFileSync(join(ROOT, path), 'utf8').matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"./][^'"]*)['"]/g)) {
         if (/^@(\/|features\b)/.test(specifier)) continue;
         const library = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
         users.set(library, (users.get(library) ?? new Set()).add(featureOf(path)));
      }
   }
   return [...users]
      .map(([library, features]) => [library, [...features]])
      .filter(([library, features]) => features.length === 1 && features[0] !== null && featureOfLibrary(library) !== features[0]);
}

const modes = process.argv.slice(2);
let failed = false;

for (const mode of modes.length ? modes : ['web', 'core']) {
   console.log(`mode ${mode}`);
   const problem = await check(mode);
   if (!problem) continue;
   failed = true;
   console.error(`${problem}\n`);
}

for (const [library, [feature]] of findUnlistedLibraries()) {
   failed = true;
   console.error(`${library} is used by the ${feature} feature alone: list it in scripts/gated-features.mjs.`);
}

if (failed) process.exit(1);
