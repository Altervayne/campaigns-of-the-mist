// Guards the no-system-chrome rule for scrollbars. Every scrollable region must use the bespoke
// `<Scroller>` (src/components/ui/Scroller.tsx) so a themed, token-driven overlay bar ships in place of
// the OS scrollbar. A raw Tailwind `overflow-*-auto` / `overflow-*-scroll` container is a raw native bar.
//
// This check scans src/**/*.tsx for those classes and fails the build if any appear outside Scroller.tsx
// itself and the ALLOWLIST below.
//
// The sweep is done: every scroll region uses <Scroller> (a textarea scrolls
// itself, with its bar styled in src/app/global.css). The allowlist is now a CLOSED set of two deliberate exceptions - do not grow it.
// A new scroll container must use <Scroller>; adding a file here needs a real justification like the two below.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = 'src';
const SCROLLER = 'src/components/ui/Scroller.tsx';
const RE = /\boverflow-(x-|y-)?(auto|scroll)\b/;

// The two deliberate exceptions (closed set):
//  - ErrorBoundary: the last-resort crash screen, pinned to the Neutral theme; a broken theme may be the
//    crash, so it carries no extra scroll machinery.
//  - ToolbeltFAB: a bespoke thumb-zone ring (mask fade + per-row scale on scroll) that already hides its
//    own bar; no OS chrome ships and a wrapper would break the ring.
const ALLOWLIST = new Set([
   'src/components/ErrorBoundary.tsx',
   'src/components/mobile/toolbelt/ToolbeltFAB.tsx',
]);

const toPosix = (p) => p.split(sep).join('/');

function walk(dir) {
   const out = [];
   for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) out.push(...walk(full));
      else out.push(full);
   }
   return out;
}

const files = walk(ROOT)
   .map((p) => toPosix(relative('.', p)))
   .filter((p) => p.endsWith('.tsx') && p !== SCROLLER);

const violations = [];
for (const file of files) {
   if (ALLOWLIST.has(file)) continue;
   const lines = readFileSync(file, 'utf8').split('\n');
   lines.forEach((line, index) => {
      if (RE.test(line)) violations.push({ file, line: index + 1, text: line.trim() });
   });
}

// Report any allowlist entry that no longer has a raw scroll container, so it can be pruned.
const stale = [...ALLOWLIST].filter((file) => {
   try {
      return !RE.test(readFileSync(file, 'utf8'));
   } catch {
      return true;
   }
}).sort();

console.log(`scrollbar check: ${files.length} .tsx scanned, ${ALLOWLIST.size} on the allowlist`);

if (stale.length) {
   console.log(`\n${stale.length} allowlist entr(y/ies) no longer need listing - remove them:`);
   for (const file of stale) console.log(`    ${file}`);
}

if (violations.length) {
   console.error(`\n${violations.length} raw scroll container(s) outside <Scroller> and the allowlist:`);
   for (const v of violations) console.error(`    ${v.file}:${v.line}  ${v.text}`);
   console.error('\n  Use <Scroller> (src/components/ui/Scroller.tsx), or add the file to the allowlist if it is deferred.');
   process.exit(1);
}

console.log(`\nscrollbar OK: no raw scroll containers outside <Scroller> and the allowlist.`);
