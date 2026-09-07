// -- Library Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import {
   rememberBaseBlob,
   rememberBaseBitmap,
   getCachedBaseBlob,
   getCachedBaseBitmap,
   releaseBaseTextureCache,
} from './mapBaseTextureCache';

/*
 * The 1-entry base-texture cache: it retains the last decoded base blob AND its ImageBitmap so a node swap can
 * freeze the outgoing level synchronously. The slot self-bounds - remembering a different texture closes the
 * prior bitmap - and a bitmap that arrives after the slot moved on is dropped, never stored.
 */

const fakeBitmap = (): ImageBitmap => ({ width: 4, height: 4, close: vi.fn() } as unknown as ImageBitmap);

afterEach(() => releaseBaseTextureCache());

describe('mapBaseTextureCache', () => {
   it('remembers and returns the blob for the matching key', () => {
      const blob = new Blob(['a']);
      rememberBaseBlob('h1', false, blob);
      expect(getCachedBaseBlob('h1', false)).toBe(blob);
      expect(getCachedBaseBlob('other', false)).toBeNull();
   });

   it('attaches a decoded bitmap retrievable for the matching key', () => {
      const bitmap = fakeBitmap();
      rememberBaseBlob('h1', false, new Blob(['a']));
      rememberBaseBitmap('h1', false, bitmap);
      expect(getCachedBaseBitmap('h1', false)).toBe(bitmap);
      expect(getCachedBaseBitmap('h1', false)).not.toBeNull();
   });

   it('returns a null bitmap before one is attached', () => {
      rememberBaseBlob('h1', false, new Blob(['a']));
      expect(getCachedBaseBitmap('h1', false)).toBeNull();
   });

   it('closes the prior bitmap when a different texture is remembered', () => {
      const bitmap = fakeBitmap();
      rememberBaseBlob('h1', false, new Blob(['a']));
      rememberBaseBitmap('h1', false, bitmap);

      rememberBaseBlob('h2', false, new Blob(['b'])); // slot moves to h2

      expect(bitmap.close).toHaveBeenCalledTimes(1);
      expect(getCachedBaseBitmap('h1', false)).toBeNull();
      expect(getCachedBaseBitmap('h2', false)).toBeNull(); // h2 has no bitmap yet
   });

   it('keeps the decoded bitmap when the same texture blob is re-remembered', () => {
      const bitmap = fakeBitmap();
      rememberBaseBlob('h1', false, new Blob(['a']));
      rememberBaseBitmap('h1', false, bitmap);

      rememberBaseBlob('h1', false, new Blob(['a2'])); // same key, fresh blob

      expect(bitmap.close).not.toHaveBeenCalled();
      expect(getCachedBaseBitmap('h1', false)).toBe(bitmap);
   });

   it('drops (closes) a stale bitmap whose slot already moved on', () => {
      const stale = fakeBitmap();
      rememberBaseBlob('h1', false, new Blob(['a']));
      rememberBaseBlob('h2', false, new Blob(['b'])); // h1 is no longer resident

      rememberBaseBitmap('h1', false, stale); // arrives late

      expect(stale.close).toHaveBeenCalledTimes(1);
      expect(getCachedBaseBitmap('h1', false)).toBeNull();
      expect(getCachedBaseBitmap('h2', false)).toBeNull();
   });

   it('release closes the held bitmap and clears the slot', () => {
      const bitmap = fakeBitmap();
      rememberBaseBlob('h1', false, new Blob(['a']));
      rememberBaseBitmap('h1', false, bitmap);

      releaseBaseTextureCache();

      expect(bitmap.close).toHaveBeenCalledTimes(1);
      expect(getCachedBaseBlob('h1', false)).toBeNull();
      expect(getCachedBaseBitmap('h1', false)).toBeNull();
   });
});
