// @vitest-environment jsdom

// -- Library Imports --
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { parseEnvelopeHead, readEnvelopeHead } from './envelopeHead';
import { envelope, oddFile, installRealBlobs } from './keptFileFixtures';

beforeAll(() => void installRealBlobs());
afterAll(() => vi.unstubAllGlobals());

describe('the start of an export', () => {
   it.each([
      ['a plain export', '{"fileType":"NOTE","game":"NEUTRAL","version":"2.0.0","content":{"a"', { fileType: 'NOTE', version: '2.0.0' }],
      ['spaced out, in another order', ' {\n "version" : "2.0.0" ,\n "fileType" : "NOTE", "n": -1.5e3, "b": null, "content" : {', { fileType: 'NOTE', version: '2.0.0' }],
      ['escaped text', String.raw`{"title":"a \"content\": { b","fileType":"NO\u0054E","version":"1","content":{`, { fileType: 'NOTE', version: '1' }],
   ])('is read from %s', (_label, text, head) => expect(parseEnvelopeHead(text)).toEqual(head));

   it.each([
      ['the version comes after the content', '{"fileType":"NOTE","content":{"version":"9.0.0"'],
      ['the type is not text', '{"fileType":7,"version":"9.0.0","content":{'],
      ['there is no version', '{"fileType":"NOTE","content":{'],
      ['the version is not text', '{"fileType":"NOTE","version":9,"content":{'],
      ['the content is not an object', '{"fileType":"NOTE","version":"9.0.0","content":"text"'],
      ['something larger comes first', '{"fileType":"NOTE","tags":{},"version":"9.0.0","content":{'],
      ['the content is out of reach', '{"fileType":"NOTE","version":"9.0.0",'],
      ['it is no JSON', 'fileType: NOTE'],
      ['it is a list', '[{"fileType":"NOTE","version":"9.0.0","content":{'],
      ['a value is broken', String.raw`{"fileType":"NO\qTE","version":"9.0.0","content":{`],
      ['it is empty', ''],
   ])('settles nothing when %s', (_label, text) => expect(parseEnvelopeHead(text)).toBeNull());

   it('is read past a byte order mark, without reading the rest', async () => {
      const file = oddFile('odd.cotm', 'x'.repeat(100_000));
      const whole = vi.spyOn(file, 'arrayBuffer');
      expect(await readEnvelopeHead(file)).toEqual({ fileType: 'WORLD', version: '9.0.0' });
      expect(whole).not.toHaveBeenCalled();
   });

   it('settles nothing in a file that breaks off', async () => {
      const file = envelope({});
      expect(await readEnvelopeHead(file)).not.toBeNull();
      expect(await readEnvelopeHead(new File([file.slice(0, -4)], 'cut.cotm'))).toBeNull();
   });
});
