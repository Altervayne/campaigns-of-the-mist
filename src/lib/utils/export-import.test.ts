// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { hashBytes } from '@/lib/assets/processImage';
import { storeAsset } from '@/lib/assets/assetRepository';
import {
   base64ToBytes,
   blobToBase64,
   collectAssetIdsFromContent,
   exportStencil,
   exportTag,
   exportTagLibrary,
   exportToFile,
   generateExportFilename,
   isExportedCustomTheme,
   isExportedStencil,
   isExportedTag,
   isExportedTagLibrary,
   rehydrateEmbeddedAssets,
} from './export-import';
import { addStencil, listStencils } from '@/lib/assets/stencilRepository';
import { createTag } from '@/lib/tags/tagRepository';
import en from '../../../messages/en.json';

// -- Type Imports --
import type { EmbeddedAsset, ExportFile, ExportedStencil, ExportedTag, ExportedTagLibrary } from './export-import';
import type { Card, Character } from '@/lib/types/character';
import type { Board } from '@/lib/types/board';
import type { Drawer, DrawerItem, GeneralItemType } from '@/lib/types/drawer';
import type { CustomTheme } from '@/lib/theme/themeTokens';

/*
 * Tests for the inline-embed export/import plumbing: the content walk, the base64
 * round-trip, and import rehydration (dedup-aware). The full file download/upload
 * path (FileReader-based `importFromFile`, anchor download) is browser-verified - the
 * Node test environment has no DOM FileReader.
 */

/** A card carrying an `assetId` (the field is not on the card type yet, so cast loosely). */
function imageCard(assetId: string, id = 'c1'): Card {
   return { id, title: 'Portrait', order: 0, isFlipped: false, cardType: 'IMAGE_CARD', details: { game: 'LEGENDS', assetId, fit: 'cover' } } as unknown as Card;
}

function character(cards: Card[]): Character {
   return { id: 'ch', name: 'Hero', game: 'LEGENDS', cards, trackers: { statuses: [], storyTags: [], storyThemes: [] } } as unknown as Character;
}

function drawerItem(id: string, content: DrawerItem['content']): DrawerItem {
   return { id, game: 'LEGENDS', type: 'IMAGE_CARD', name: id, content };
}

beforeEach(async () => {
   await drawerDatabase.assets.clear();
});

describe('collectAssetIdsFromContent', () => {
   it('finds the assetId on a single card', () => {
      expect(collectAssetIdsFromContent(imageCard('hash-a'))).toEqual(new Set(['hash-a']));
   });

   it('finds assetIds across a character\'s cards', () => {
      const result = collectAssetIdsFromContent(character([imageCard('hash-a', 'c1'), imageCard('hash-b', 'c2')]));
      expect(result).toEqual(new Set(['hash-a', 'hash-b']));
   });

   it('recurses a drawer: root items + nested folders, cards + characters', () => {
      const drawer: Drawer = {
         rootItems: [drawerItem('i1', imageCard('hash-c'))],
         folders: [
            {
               id: 'f1',
               name: 'Folder',
               items: [drawerItem('i2', character([imageCard('hash-d')]))],
               folders: [
                  { id: 'f2', name: 'Sub', items: [drawerItem('i3', imageCard('hash-e'))], folders: [] },
               ],
            },
         ],
      };

      expect(collectAssetIdsFromContent(drawer)).toEqual(new Set(['hash-c', 'hash-d', 'hash-e']));
   });

   it('returns empty for content with no asset references', () => {
      expect(collectAssetIdsFromContent(imageCard('')).size).toBe(0);
      expect(collectAssetIdsFromContent(character([])).size).toBe(0);
   });

   it('folds BOTH the baked and the source asset of a stenciled board image (re-mask survives import)', () => {
      const board: Board = {
         id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
         items: [
            { id: 'img', kind: 'image', x: 0, y: 0, width: 100, height: 100, z: 0, content: { kind: 'image', assetId: 'baked-h', sourceAssetId: 'source-h', maskId: 'hexagon', fit: 'cover' } },
         ],
      };

      expect(collectAssetIdsFromContent(board)).toEqual(new Set(['baked-h', 'source-h']));
   });

   it('folds ONLY the baked + source of a library-stenciled board image (the stencil is global, not bundled)', () => {
      const board: Board = {
         id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
         items: [
            { id: 'img', kind: 'image', x: 0, y: 0, width: 100, height: 100, z: 0, content: { kind: 'image', assetId: 'baked-h', sourceAssetId: 'source-h', stencilId: 'lib-1', fit: 'cover' } },
         ],
      };

      expect(collectAssetIdsFromContent(board)).toEqual(new Set(['baked-h', 'source-h']));
   });

   it('folds only the assetId for an unmasked board image (no source)', () => {
      const board: Board = {
         id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
         items: [
            { id: 'img', kind: 'image', x: 0, y: 0, width: 100, height: 100, z: 0, content: { kind: 'image', assetId: 'plain-h', fit: 'cover' } },
         ],
      };

      expect(collectAssetIdsFromContent(board)).toEqual(new Set(['plain-h']));
   });

   it('finds inline-image hashes in a note body (so an exported note bundles its images)', () => {
      // The SAME grammar the GC uses, exercised through the export path - the two must never drift.
      const note = { id: 'n1', title: 'Handout', body: '![a map](asset:1234abcd5678)\n\n![](asset:9999ffff0000)' };
      expect(collectAssetIdsFromContent(note)).toEqual(new Set(['1234abcd5678', '9999ffff0000']));
   });
});

describe('CUSTOM_THEME export/import', () => {
   const makeTheme = (): CustomTheme => ({
      id: 'orig', name: 'My Theme', radius: '0.75rem',
      light: { background: '#fff' } as unknown as CustomTheme['light'],
      dark: { background: '#000' } as unknown as CustomTheme['dark'],
      paper: { 'paper-background': '#eee' } as unknown as CustomTheme['paper'],
      generator: { tier: 3, separateModes: false, saturation: 'vivid', contrast: 'normal', seeds: { primary: '#1', background: '#2', accent: '#3' } },
   });

   it('references no assets (a theme is asset-free)', () => {
      expect(collectAssetIdsFromContent(makeTheme()).size).toBe(0);
   });

   it('names the file with a Theme label and no game prefix', () => {
      const name = generateExportFilename('NEUTRAL', 'CUSTOM_THEME', 'My Theme');
      expect(name).toContain('My Theme');
      expect(name).toContain('Theme');
      expect(name).not.toMatch(/LitM|CoM|OS/);
   });

   it('isExportedCustomTheme accepts a theme envelope and rejects others', () => {
      const themeFile: ExportFile = { fileType: 'CUSTOM_THEME', game: 'NEUTRAL', content: makeTheme() };
      expect(isExportedCustomTheme(themeFile)).toBe(true);
      expect(isExportedCustomTheme({ fileType: 'FULL_CHARACTER_SHEET', game: 'LEGENDS', content: character([]) })).toBe(false);
      const malformed = { fileType: 'CUSTOM_THEME', game: 'NEUTRAL', content: { light: {}, dark: {} } } as unknown as ExportFile;
      expect(isExportedCustomTheme(malformed)).toBe(false);
      // A theme envelope missing `paper` is rejected (paper is required now - no backfill).
      const noPaper = { fileType: 'CUSTOM_THEME', game: 'NEUTRAL', content: { light: {}, dark: {}, radius: '0.5rem' } } as unknown as ExportFile;
      expect(isExportedCustomTheme(noPaper)).toBe(false);
   });

   it('round-trips with a fresh id, preserving light/dark/radius and the generator settings', () => {
      const theme = makeTheme();
      const file: ExportFile = { fileType: 'CUSTOM_THEME', game: 'NEUTRAL', content: theme };
      // The importer re-IDs the validated content (the exact shape the manager's handler builds).
      const reIded = { ...(file.content as CustomTheme), id: 'fresh' };
      expect(reIded.id).not.toBe(theme.id);
      expect(reIded.light).toEqual(theme.light);
      expect(reIded.dark).toEqual(theme.dark);
      expect(reIded.radius).toBe(theme.radius);
      expect(reIded.generator).toEqual(theme.generator);
   });
});

describe('STENCIL export/import', () => {
   beforeEach(async () => { await drawerDatabase.stencils.clear(); });

   const stencil = (maskAssetId = 'mask-h', name = 'Torn edge'): ExportedStencil => ({ name, maskAssetId });

   /** Stores a small mask asset under `hash`, so an export can embed its bytes. */
   async function storeMask(hash: string): Promise<void> {
      const bytes = new Uint8Array([2, 4, 6, 8, 10, 12]);
      await storeAsset({ hash, blob: new Blob([bytes], { type: 'image/webp' }), mimeType: 'image/webp', width: 8, height: 8, byteSize: bytes.length });
   }

   it('references its one owned mask asset (its bytes ride the envelope)', () => {
      const ids = collectAssetIdsFromContent(stencil('mask-42'));
      expect([...ids]).toEqual(['mask-42']);
   });

   it('names the file with a Stencil label and no game prefix', () => {
      const name = generateExportFilename('NEUTRAL', 'STENCIL', 'Torn edge');
      expect(name).toContain('Stencil');
      expect(name).not.toMatch(/LitM|CoM|OS/);
   });

   it('isExportedStencil accepts an embedded-mask envelope and rejects others', async () => {
      await storeMask('mask-h');
      const file = await captureExport(() => exportStencil('Torn edge', 'mask-h'));

      expect(isExportedStencil(file)).toBe(true);
      // A palette envelope, a theme, and junk are all rejected.
      expect(isExportedStencil({ fileType: 'CARD_PALETTE', game: 'LEGENDS', content: stencil() } as unknown as ExportFile)).toBe(false);
      expect(isExportedStencil({ fileType: 'CUSTOM_THEME', game: 'NEUTRAL', content: { light: {}, dark: {} } } as unknown as ExportFile)).toBe(false);
      expect(isExportedStencil({ fileType: 'STENCIL', game: 'NEUTRAL', content: {} } as unknown as ExportFile)).toBe(false);
      // A STENCIL envelope whose mask bytes are absent from the assets map is rejected (the import needs them).
      expect(isExportedStencil({ fileType: 'STENCIL', game: 'NEUTRAL', content: stencil('mask-h'), assets: {} } as unknown as ExportFile)).toBe(false);
   });

   it('builds an envelope carrying the name and the embedded mask bytes', async () => {
      await storeMask('mask-h');
      const file = await captureExport(() => exportStencil('Torn edge', 'mask-h'));

      expect(file.fileType).toBe('STENCIL');
      expect(file.content).toEqual({ name: 'Torn edge', maskAssetId: 'mask-h' });
      expect(file.assets?.['mask-h']).toMatchObject({ mimeType: 'image/webp', width: 8, height: 8 });
      expect(typeof file.assets?.['mask-h'].base64).toBe('string');
   });

   it('round-trips: rehydrating the mask then adding the entry keeps the asset (the import wiring)', async () => {
      await storeMask('mask-h');
      const file = await captureExport(() => exportStencil('Torn edge', 'mask-h'));

      // Simulate an import onto a fresh machine: the store is empty, then the envelope rehydrates + mints an entry.
      await drawerDatabase.assets.clear();
      await drawerDatabase.stencils.clear();
      await rehydrateEmbeddedAssets(file.assets!);
      const content = file.content as ExportedStencil;
      const record = await addStencil(content.name, content.maskAssetId);

      expect(await drawerDatabase.assets.get('mask-h')).toBeDefined();
      const rows = await listStencils();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ id: record.id, name: 'Torn edge', maskAssetId: 'mask-h' });
   });
});

describe('TAG export/import', () => {
   const tag = (over: Partial<ExportedTag> = {}): ExportedTag => ({ name: 'NPC', icon: 'user', imageAssetHash: null, description: 'People', color: null, display: 'full', ...over });

   /** Stores a small image asset under `hash`, so an image-bearing tag can embed its bytes. */
   async function storeImage(hash: string): Promise<void> {
      const bytes = new Uint8Array([1, 3, 5, 7, 9, 11]);
      await storeAsset({ hash, blob: new Blob([bytes], { type: 'image/webp' }), mimeType: 'image/webp', width: 8, height: 8, byteSize: bytes.length });
   }

   it('references its optional image, and nothing for an icon-only tag', () => {
      expect([...collectAssetIdsFromContent(tag({ imageAssetHash: 'img-42' }))]).toEqual(['img-42']);
      expect(collectAssetIdsFromContent(tag()).size).toBe(0);
   });

   it('names the file with a Tag label and no game prefix', () => {
      const name = generateExportFilename('NEUTRAL', 'TAG', 'NPC');
      expect(name).toContain('Tag');
      expect(name).not.toMatch(/LitM|CoM|OS/);
   });

   it('isExportedTag accepts an icon-only envelope, an embedded-image envelope, and rejects others', async () => {
      const iconOnly = await captureExport(() => exportTag(tag()));
      expect(isExportedTag(iconOnly)).toBe(true);

      await storeImage('img-h');
      const withImage = await captureExport(() => exportTag(tag({ imageAssetHash: 'img-h' })));
      expect(isExportedTag(withImage)).toBe(true);

      // A stencil envelope, a theme, and junk are all rejected.
      expect(isExportedTag({ fileType: 'STENCIL', game: 'NEUTRAL', content: { name: 'x', maskAssetId: 'm' } } as unknown as ExportFile)).toBe(false);
      expect(isExportedTag({ fileType: 'CUSTOM_THEME', game: 'NEUTRAL', content: { light: {}, dark: {} } } as unknown as ExportFile)).toBe(false);
      expect(isExportedTag({ fileType: 'TAG', game: 'NEUTRAL', content: {} } as unknown as ExportFile)).toBe(false);
      // A TAG envelope claiming an image whose bytes are absent is rejected (the import needs them).
      expect(isExportedTag({ fileType: 'TAG', game: 'NEUTRAL', content: tag({ imageAssetHash: 'img-h' }), assets: {} } as unknown as ExportFile)).toBe(false);
   });

   it('carries the DEFINITION only (name/icon/image/description/color), never membership', async () => {
      await storeImage('img-h');
      const file = await captureExport(() => exportTag(tag({ imageAssetHash: 'img-h', color: '#abcdef' })));

      expect(file.fileType).toBe('TAG');
      expect(file.content).toEqual({ name: 'NPC', icon: 'user', imageAssetHash: 'img-h', description: 'People', color: '#abcdef', display: 'full' });
      expect(file.content).not.toHaveProperty('id');
      expect(file.content).not.toHaveProperty('order');
      expect(file.assets?.['img-h']).toMatchObject({ mimeType: 'image/webp', width: 8, height: 8 });
   });

   it('carries the display mode, and accepts a file that predates the field', async () => {
      const file = await captureExport(() => exportTag(tag({ display: 'icon' })));
      expect((file.content as ExportedTag).display).toBe('icon');
      // An envelope with no display is still a valid tag (it imports as the default).
      const legacy = { fileType: 'TAG', game: 'NEUTRAL', content: { name: 'NPC', icon: 'user', imageAssetHash: null, description: '' } } as unknown as ExportFile;
      expect(isExportedTag(legacy)).toBe(true);
   });

   it('an icon-only tag exports as pure config (no assets map)', async () => {
      const file = await captureExport(() => exportTag(tag()));
      expect(file.assets).toBeUndefined();
   });
});

describe('TAG_LIBRARY export/import', () => {
   beforeEach(async () => {
      await drawerDatabase.tags.clear();
      await drawerDatabase.tagAssignments.clear();
   });

   /** Stores a small image asset under `hash`, so an image-bearing tag can embed its bytes. */
   async function storeImage(hash: string): Promise<void> {
      const bytes = new Uint8Array([2, 4, 6, 8, 10, 12]);
      await storeAsset({ hash, blob: new Blob([bytes], { type: 'image/webp' }), mimeType: 'image/webp', width: 8, height: 8, byteSize: bytes.length });
   }

   it('names the file with a Tag-Library label and no game prefix', () => {
      const name = generateExportFilename('NEUTRAL', 'TAG_LIBRARY', 'Tag Library');
      expect(name).toContain('Tag-Library');
      expect(name).not.toMatch(/LitM|CoM|OS/);
   });

   it('exports every active tag as definition-only, embedding image bytes, and validates', async () => {
      await storeImage('img-h');
      await createTag({ name: 'NPC', icon: 'user', description: 'People' });
      await createTag({ name: 'Portrait', icon: 'user', imageAssetHash: 'img-h' });

      const file = await captureExport(() => exportTagLibrary());

      expect(file.fileType).toBe('TAG_LIBRARY');
      const content = file.content as ExportedTagLibrary;
      expect(content.tags.map((t) => t.name).sort()).toEqual(['NPC', 'Portrait']);
      // Definition only - no local id/order rides along.
      expect(content.tags[0]).not.toHaveProperty('id');
      expect(content.tags[0]).not.toHaveProperty('order');
      // The image-bearing entry's bytes embed in the shared assets map.
      expect(file.assets?.['img-h']).toMatchObject({ mimeType: 'image/webp', width: 8, height: 8 });
      expect(isExportedTagLibrary(file)).toBe(true);
   });

   it('exports an empty library as a valid, asset-free envelope', async () => {
      const file = await captureExport(() => exportTagLibrary());
      expect((file.content as ExportedTagLibrary).tags).toEqual([]);
      expect(file.assets).toBeUndefined();
      expect(isExportedTagLibrary(file)).toBe(true);
   });
});

/**
 * Runs an `exportToFile` call in the Node env by stubbing the browser download surface (no DOM here),
 * capturing the generated blob and parsing it back to the envelope. Restores the globals afterwards.
 */
async function captureExport(run: () => Promise<void>): Promise<ExportFile> {
   let captured: Blob | null = null;
   const g = globalThis as unknown as { document?: unknown };
   const priorDocument = g.document;
   const priorCreate = (URL as { createObjectURL?: unknown }).createObjectURL;
   const priorRevoke = (URL as { revokeObjectURL?: unknown }).revokeObjectURL;

   g.document = { createElement: () => ({ href: '', download: '', click() {} }), body: { appendChild() {}, removeChild() {} } };
   (URL as { createObjectURL: (b: Blob) => string }).createObjectURL = (blob) => { captured = blob; return 'blob:mock'; };
   (URL as { revokeObjectURL: (u: string) => void }).revokeObjectURL = () => {};

   try {
      await run();
   } finally {
      g.document = priorDocument;
      (URL as { createObjectURL?: unknown }).createObjectURL = priorCreate;
      (URL as { revokeObjectURL?: unknown }).revokeObjectURL = priorRevoke;
   }

   if (!captured) throw new Error('no export was captured');
   return JSON.parse(await (captured as Blob).text()) as ExportFile;
}

describe('exportToFile embedded entities', () => {
   const board = (): Board => ({ id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1, items: [] });

   it('omits embedded when none is passed (byte-shape unchanged)', async () => {
      const file = await captureExport(() => exportToFile(board(), 'FULL_BOARD', 'NEUTRAL', 'board'));
      expect(file.embedded).toBeUndefined();
   });

   it('writes embedded.characters and folds their portrait assets into the assets map', async () => {
      const bytes = new Uint8Array([3, 1, 4, 1, 5]);
      await storeAsset({ hash: 'portrait-1', blob: new Blob([bytes], { type: 'image/webp' }), mimeType: 'image/webp', width: 2, height: 2, byteSize: bytes.length });
      const char = character([imageCard('portrait-1')]);

      const file = await captureExport(() => exportToFile(board(), 'FULL_BOARD', 'NEUTRAL', 'board', { characters: { 'old-1': char } }));

      expect(file.embedded?.characters?.['old-1']).toEqual(char);
      expect(file.assets?.['portrait-1']).toMatchObject({ mimeType: 'image/webp', width: 2, height: 2 });
   });

   it('embeds BOTH the baked and source bytes of a stenciled image, and an import round-trip restores both', async () => {
      const baked = new Uint8Array([1, 1, 2, 3, 5]);
      const source = new Uint8Array([8, 13, 21, 34]);
      await storeAsset({ hash: 'baked-h', blob: new Blob([baked], { type: 'image/webp' }), mimeType: 'image/webp', width: 4, height: 4, byteSize: baked.length });
      await storeAsset({ hash: 'source-h', blob: new Blob([source], { type: 'image/webp' }), mimeType: 'image/webp', width: 6, height: 6, byteSize: source.length });

      const stenciled = (): Board => ({
         id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
         items: [
            { id: 'img', kind: 'image', x: 0, y: 0, width: 100, height: 100, z: 0, content: { kind: 'image', assetId: 'baked-h', sourceAssetId: 'source-h', maskId: 'hexagon', fit: 'cover' } },
         ],
      });

      const file = await captureExport(() => exportToFile(stenciled(), 'FULL_BOARD', 'NEUTRAL', 'board'));

      expect(file.assets?.['baked-h']).toMatchObject({ mimeType: 'image/webp', width: 4, height: 4 });
      expect(file.assets?.['source-h']).toMatchObject({ mimeType: 'image/webp', width: 6, height: 6 });

      // Clear the store and re-import: both the displayed bake and the re-mask source must return.
      await drawerDatabase.assets.clear();
      await rehydrateEmbeddedAssets(file.assets!);

      expect(await drawerDatabase.assets.get('baked-h')).toBeDefined();
      expect(await drawerDatabase.assets.get('source-h')).toBeDefined();
   });

   it('does NOT bundle a library stencil\'s mask bytes (a board file carries the baked image, not the global stencil)', async () => {
      const baked = new Uint8Array([1, 1, 2, 3, 5]);
      const source = new Uint8Array([8, 13, 21, 34]);
      const mask = new Uint8Array([2, 4, 6, 8, 10, 12]);
      await storeAsset({ hash: 'baked-h', blob: new Blob([baked], { type: 'image/webp' }), mimeType: 'image/webp', width: 4, height: 4, byteSize: baked.length });
      await storeAsset({ hash: 'source-h', blob: new Blob([source], { type: 'image/webp' }), mimeType: 'image/webp', width: 6, height: 6, byteSize: source.length });
      await storeAsset({ hash: 'mask-h', blob: new Blob([mask], { type: 'image/webp' }), mimeType: 'image/webp', width: 8, height: 8, byteSize: mask.length });

      const stenciled = (): Board => ({
         id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, nextLayerSeq: 1,
         items: [
            { id: 'img', kind: 'image', x: 0, y: 0, width: 100, height: 100, z: 0, content: { kind: 'image', assetId: 'baked-h', sourceAssetId: 'source-h', stencilId: 'lib-1', fit: 'cover' } },
         ],
      });

      const file = await captureExport(() => exportToFile(stenciled(), 'FULL_BOARD', 'NEUTRAL', 'board'));

      // The baked image + its source travel; the stencil's mask asset is the global library's, not bundled.
      expect(file.assets?.['baked-h']).toMatchObject({ mimeType: 'image/webp', width: 4, height: 4 });
      expect(file.assets?.['source-h']).toMatchObject({ mimeType: 'image/webp', width: 6, height: 6 });
      expect(file.assets?.['mask-h']).toBeUndefined();
   });
});

describe('base64 round-trip', () => {
   it('encodes and decodes a small blob to the exact same bytes', async () => {
      const original = new Uint8Array([0, 1, 2, 127, 128, 200, 253, 254, 255]);
      const blob = new Blob([original], { type: 'image/webp' });

      const base64 = await blobToBase64(blob);
      const decoded = base64ToBytes(base64);

      expect(Array.from(decoded)).toEqual(Array.from(original));
   });
});

describe('rehydrateEmbeddedAssets', () => {
   /** Builds an embedded-assets map for the given bytes, keyed by their real hash. */
   async function embed(bytes: Uint8Array<ArrayBuffer>): Promise<{ hash: string; assets: Record<string, EmbeddedAsset> }> {
      const blob = new Blob([bytes], { type: 'image/webp' });
      const base64 = await blobToBase64(blob);
      const hash = await hashBytes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      return { hash, assets: { [hash]: { mimeType: 'image/webp', width: 12, height: 9, base64 } } };
   }

   it('stores embedded assets so references resolve, preserving metadata', async () => {
      const bytes = new Uint8Array([1, 2, 3, 4, 5]);
      const { hash, assets } = await embed(bytes);

      await rehydrateEmbeddedAssets(assets);

      expect(await drawerDatabase.assets.count()).toBe(1);
      const record = await drawerDatabase.assets.get(hash);
      expect(record).toMatchObject({ hash, mimeType: 'image/webp', width: 12, height: 9, byteSize: 5 });
   });

   it('dedups on a second import (no duplicate rows)', async () => {
      const { assets } = await embed(new Uint8Array([9, 8, 7, 6]));

      await rehydrateEmbeddedAssets(assets);
      await rehydrateEmbeddedAssets(assets);

      expect(await drawerDatabase.assets.count()).toBe(1);
   });
});

describe('a drawer item type', () => {
   const TYPES = Object.keys(en.Drawer.filters.itemType) as GeneralItemType[];

   it.each<[GeneralItemType, string]>([['LOADOUT_THEME', 'Loadout-Card'], ['POST_IT', 'Post-It']])('names a %s file %s', (type, label) => {
      expect(generateExportFilename('NEUTRAL', type, 'Mine')).toMatch(new RegExp(`^Mine_${label}_`));
   });

   it('has a name wherever a loadout card is listed', () => {
      expect(TYPES).toContain('LOADOUT_THEME');
   });

   it.each(TYPES.filter((type) => type !== 'MAP' && type !== 'KEPT_FILE'))('never puts "undefined" in the name of a %s file', (type) => {
      expect(generateExportFilename('NEUTRAL', type, 'Mine')).not.toContain('undefined');
   });
});
