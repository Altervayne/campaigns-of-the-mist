// -- Other Library Imports --
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function filesUnder(folder: string): string[] {
   return readdirSync(join(root, folder)).flatMap((name) => {
      const path = `${folder}/${name}`;
      return statSync(join(root, path)).isDirectory() ? filesUnder(path) : [path];
   });
}

describe('self-hosted fonts', () => {
   const urls = [...read('src/app/fonts.css').matchAll(/url\('([^']+)'\)/g)].map((match) => match[1]);
   const preloads = [...read('index.html').matchAll(/href="(\/fonts\/[^"]+)"/g)].map((match) => match[1]);

   it('declares a face for every font file, and every face has its file', () => {
      const shipped = filesUnder('public/fonts').filter((path) => path.endsWith('.woff2'));
      expect(urls.map((url) => `public${url}`).sort()).toEqual(shipped.sort());
      expect(urls.filter((url) => !existsSync(join(root, 'public', url)))).toEqual([]);
   });

   it('preloads only declared faces', () => {
      expect(preloads.length).toBeGreaterThan(0);
      expect(preloads.filter((url) => !urls.includes(url))).toEqual([]);
   });

   // Reads every source file, which can be slow on a busy machine.
   it('asks Google for nothing', () => {
      const sources = filesUnder('src').filter((path) => /\.(ts|tsx|css|html|json)$/.test(path) && !/\.test\.tsx?$/.test(path));
      const offenders = ['index.html', 'vite.config.ts', ...sources].filter((path) => /googleapis|gstatic/.test(read(path)));
      expect(offenders).toEqual([]);
   }, 30_000);
});
