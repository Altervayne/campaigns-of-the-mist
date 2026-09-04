// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { resolveStencilSourceHash, stenciledImageContent, resetImageContent, toggleImageFit, swappedImageContent } from './stencilContent';

// -- Type Imports --
import type { ImageBoardContent } from '@/lib/types/board';

/*
 * The stencil never stacks masks: it always resolves the un-masked original, then either bakes a new
 * masked asset (keeping that original as `sourceAssetId`) or drops back to the plain original. These
 * cover source resolution and the masked-vs-reset content shapes; the canvas bake/store is browser-only.
 */

describe('resolveStencilSourceHash', () => {
   it('uses the plain assetId for an unmasked image', () => {
      const content: ImageBoardContent = { kind: 'image', assetId: 'orig', fit: 'cover' };
      expect(resolveStencilSourceHash(content)).toBe('orig');
   });

   it('uses sourceAssetId for an already-masked image, ignoring the baked assetId', () => {
      const content: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', maskId: 'hexagon' };
      expect(resolveStencilSourceHash(content)).toBe('orig');
   });

   it('uses sourceAssetId for a library-masked image too', () => {
      const content: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', stencilId: 'lib-1' };
      expect(resolveStencilSourceHash(content)).toBe('orig');
   });

   it('is null for an empty image box', () => {
      const content: ImageBoardContent = { kind: 'image', assetId: null, fit: 'contain' };
      expect(resolveStencilSourceHash(content)).toBeNull();
   });
});

describe('stenciledImageContent', () => {
   it('shows the baked asset, keeps the source, records the preset, and preserves fit', () => {
      expect(stenciledImageContent('baked', 'orig', { preset: 'hexagon' }, 'contain')).toEqual({
         kind: 'image',
         assetId: 'baked',
         fit: 'contain',
         sourceAssetId: 'orig',
         maskId: 'hexagon',
      });
   });

   it('records a library stencil as stencilId, with no preset maskId', () => {
      const next = stenciledImageContent('baked', 'orig', { library: 'lib-1' }, 'cover');
      expect(next).toEqual({
         kind: 'image',
         assetId: 'baked',
         fit: 'cover',
         sourceAssetId: 'orig',
         stencilId: 'lib-1',
      });
      expect(next.maskId).toBeUndefined();
   });

   it('re-masking keeps the same source while swapping the baked asset and mask', () => {
      const masked: ImageBoardContent = { kind: 'image', assetId: 'baked1', fit: 'cover', sourceAssetId: 'orig', maskId: 'hexagon' };
      const source = resolveStencilSourceHash(masked)!;
      const next = stenciledImageContent('baked2', source, { preset: 'torn-edge' }, masked.fit);
      expect(next.sourceAssetId).toBe('orig');
      expect(next.assetId).toBe('baked2');
      expect(next.maskId).toBe('torn-edge');
   });

   it('re-masking a preset to a library stencil drops maskId in favor of stencilId', () => {
      const masked: ImageBoardContent = { kind: 'image', assetId: 'baked1', fit: 'cover', sourceAssetId: 'orig', maskId: 'hexagon' };
      const source = resolveStencilSourceHash(masked)!;
      const next = stenciledImageContent('baked2', source, { library: 'lib-1' }, masked.fit);
      expect(next.sourceAssetId).toBe('orig');
      expect(next.stencilId).toBe('lib-1');
      expect(next.maskId).toBeUndefined();
   });
});

describe('resetImageContent', () => {
   it('drops the mask fields and returns to the plain original', () => {
      expect(resetImageContent('orig', 'cover')).toEqual({ kind: 'image', assetId: 'orig', fit: 'cover' });
   });

   it('resetting a masked image restores its resolved source', () => {
      const masked: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'contain', sourceAssetId: 'orig', maskId: 'organic-blob' };
      const source = resolveStencilSourceHash(masked)!;
      const next = resetImageContent(source, masked.fit);
      expect(next).toEqual({ kind: 'image', assetId: 'orig', fit: 'contain' });
      expect(next.sourceAssetId).toBeUndefined();
      expect(next.maskId).toBeUndefined();
   });

   it('resetting a library-masked image drops the stencilId too', () => {
      const masked: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', stencilId: 'lib-1' };
      const source = resolveStencilSourceHash(masked)!;
      const next = resetImageContent(source, masked.fit);
      expect(next).toEqual({ kind: 'image', assetId: 'orig', fit: 'cover' });
      expect(next.stencilId).toBeUndefined();
   });
});

describe('toggleImageFit', () => {
   it('flips cover to contain and back', () => {
      expect(toggleImageFit({ kind: 'image', assetId: 'a', fit: 'cover' }).fit).toBe('contain');
      expect(toggleImageFit({ kind: 'image', assetId: 'a', fit: 'contain' }).fit).toBe('cover');
   });

   it('preserves the source + mask fields of a stenciled image (never strands the original)', () => {
      const preset: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', maskId: 'hexagon' };
      expect(toggleImageFit(preset)).toEqual({ kind: 'image', assetId: 'baked', fit: 'contain', sourceAssetId: 'orig', maskId: 'hexagon' });

      const library: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'contain', sourceAssetId: 'orig', stencilId: 'lib-1' };
      expect(toggleImageFit(library)).toEqual({ kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', stencilId: 'lib-1' });
   });
});

describe('swappedImageContent', () => {
   it('keeps every appearance field and only changes the assetId', () => {
      const styled: ImageBoardContent = {
         kind: 'image',
         assetId: 'old',
         fit: 'contain',
         frame: 'polaroid',
         border: { color: '#123456', width: 3, radius: 6 },
         shadow: 'lg',
         filter: 'sepia',
         opacity: 0.5,
         brightness: 1.2,
         contrast: 0.8,
         saturation: 1.5,
      };
      expect(swappedImageContent(styled, 'new')).toEqual({ ...styled, assetId: 'new' });
   });

   it('drops the mask trio so a swapped picture reads as unmasked', () => {
      const masked: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', maskId: 'hexagon', filter: 'noir' };
      const next = swappedImageContent(masked, 'fresh');
      expect(next).toEqual({ kind: 'image', assetId: 'fresh', fit: 'cover', filter: 'noir' });
      expect(next.sourceAssetId).toBeUndefined();
      expect(next.maskId).toBeUndefined();
   });

   it('drops a library stencil reference too', () => {
      const masked: ImageBoardContent = { kind: 'image', assetId: 'baked', fit: 'cover', sourceAssetId: 'orig', stencilId: 'lib-1' };
      const next = swappedImageContent(masked, 'fresh');
      expect(next.stencilId).toBeUndefined();
      expect(next.sourceAssetId).toBeUndefined();
   });

   it('does not mutate the input content', () => {
      const original: ImageBoardContent = { kind: 'image', assetId: 'old', fit: 'cover', maskId: 'hexagon', sourceAssetId: 'orig' };
      swappedImageContent(original, 'new');
      expect(original.assetId).toBe('old');
      expect(original.maskId).toBe('hexagon');
   });
});
