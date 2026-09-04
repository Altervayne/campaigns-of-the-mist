// Generates messages/<locale>_incomplete.json: en.json's full key set with the locale's existing
// translations kept and every missing key filled with the placeholder, mirroring en's structure and
// order. Stale keys (present in the locale, absent in en) are dropped. A translation handoff file - it
// never touches the real <locale>.json.
//
// Usage: node scripts/gen-locale-incomplete.mjs <locale>   (e.g. de, es, fr)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const MESSAGES = join(dirname(fileURLToPath(import.meta.url)), '..', 'messages');
const PLACEHOLDER = '[TO COMPLETE]';

const locale = process.argv[2];
if (!locale || locale === 'en') {
   console.error('Usage: node scripts/gen-locale-incomplete.mjs <locale>   (a non-en locale, e.g. de, es, fr)');
   process.exit(1);
}
const localePath = join(MESSAGES, `${locale}.json`);
if (!existsSync(localePath)) {
   console.error(`No messages/${locale}.json found.`);
   process.exit(1);
}

const en = JSON.parse(readFileSync(join(MESSAGES, 'en.json'), 'utf8'));
const target = JSON.parse(readFileSync(localePath, 'utf8'));

let kept = 0;
let filled = 0;

function merge(enNode, node) {
   // Leaf (string/number): keep the locale's primitive when present, else the placeholder.
   if (typeof enNode !== 'object' || enNode === null) {
      if (node !== undefined && typeof node !== 'object') { kept++; return node; }
      filled++; return PLACEHOLDER;
   }
   // Object/array: recurse in en's key order; a missing/mismatched branch resolves to placeholders.
   const out = Array.isArray(enNode) ? [] : {};
   for (const key of Object.keys(enNode)) {
      const child = (typeof node === 'object' && node !== null) ? node[key] : undefined;
      out[key] = merge(enNode[key], child);
   }
   return out;
}

// Leaf count of a subtree, for the stale-key report.
function leaves(node) {
   if (typeof node !== 'object' || node === null) return 1;
   return Object.values(node).reduce((sum, value) => sum + leaves(value), 0);
}
function countStale(enNode, node) {
   if (typeof node !== 'object' || node === null) return 0;
   let stale = 0;
   for (const key of Object.keys(node)) {
      if (typeof enNode !== 'object' || enNode === null || !(key in enNode)) stale += leaves(node[key]);
      else stale += countStale(enNode[key], node[key]);
   }
   return stale;
}

const result = merge(en, target);
const stale = countStale(en, target);
const outPath = join(MESSAGES, `${locale}_incomplete.json`);
writeFileSync(outPath, JSON.stringify(result, null, 3) + '\n', 'utf8');

console.log(`messages/${locale}_incomplete.json written.`);
console.log(`total keys (from en.json):   ${kept + filled}`);
console.log(`kept (existing ${locale}):        ${kept}`);
console.log(`filled (${PLACEHOLDER}):  ${filled}`);
console.log(`stale ${locale} keys dropped:      ${stale}`);
