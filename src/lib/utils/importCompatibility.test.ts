// @vitest-environment jsdom

// -- Testing Imports --
import { beforeEach, describe, expect, it } from 'vitest';
import { inc, major, minor } from 'semver';

// -- Local Imports --
import { importFromFile } from './export-import';
import { IncompatibleFileError, importErrorKey } from './importCompatibility';
import { APP_VERSION } from '@/lib/config';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';

/** Written out rather than derived, so dropping a type from the accepted set fails here. */
const EXPORTED_TYPES = [
   'FULL_DRAWER', 'FOLDER', 'CHARACTER_CARD', 'CHARACTER_THEME', 'GROUP_THEME', 'LOADOUT_THEME', 'IMAGE_CARD',
   'CHALLENGE_CARD', 'STATUS_TRACKER', 'STORY_TAG_TRACKER', 'STORY_THEME_TRACKER', 'POST_IT', 'JOURNAL', 'NOTE',
   'ROLL_TABLE', 'PDF', 'KEPT_FILE', 'FULL_CHARACTER_SHEET', 'FULL_BOARD', 'CUSTOM_THEME', 'CARD_PALETTE', 'STENCIL',
];
const ITEM_TYPES = EXPORTED_TYPES.filter((type) => !['FULL_DRAWER', 'FOLDER', 'CUSTOM_THEME', 'CARD_PALETTE', 'STENCIL'].includes(type));

const LATER_PATCH = `${major(APP_VERSION)}.${minor(APP_VERSION)}.99`;
const NEXT_MINOR = inc(APP_VERSION, 'minor')!;
const NEXT_MAJOR = inc(APP_VERSION, 'major')!;
const asset = { mimeType: 'image/webp', width: 1, height: 1, base64: btoa('bytes') };
const item = (type: unknown) => ({ id: 'i', game: 'NEUTRAL', type, name: 'Item', content: { id: 'c' } });
const folder = (type: unknown, depth = 0): object =>
   ({ id: 'f', name: 'Folder', items: depth === 0 ? [item(type)] : [], folders: depth === 0 ? [] : [folder(type, depth - 1)] });

const toFile = (envelope: object) => new File([JSON.stringify(envelope)], 'scratch.cotm');
const read = (envelope: object) => importFromFile(toFile({ game: 'NEUTRAL', version: APP_VERSION, content: { id: 'c' }, ...envelope }));
const refusal = (envelope: object) => read(envelope).then(() => 'accepted', (error: unknown) => importErrorKey(error));

const UNKNOWN = 'Notifications.general.importFailedUnknownType';
const NEWER_FILE = 'Notifications.general.importFailedNewerVersion';
const KEEP = 'Notifications.general.importFailedKeepInDrawer';
const SETTINGS_TYPES = ['CUSTOM_THEME', 'CARD_PALETTE', 'STENCIL', 'TAG', 'TAG_LIBRARY'];

beforeEach(() => drawerDatabase.assets.clear());

describe('files this version can read', () => {
   it.each(EXPORTED_TYPES)('accepts %s', async (fileType) => {
      expect((await read({ fileType })).fileType).toBe(fileType);
   });

   it.each(ITEM_TYPES)('accepts a folder and a drawer holding %s', async (type) => {
      expect(await refusal({ fileType: 'FOLDER', content: folder(type, 2) })).toBe('accepted');
      expect(await refusal({ fileType: 'FULL_DRAWER', content: { rootItems: [item(type)], folders: [folder(type)] } })).toBe('accepted');
   });

   it.each([undefined, null, '', 'not-a-version', 2, '1.0.0', '1.0.2', '1.3.1', '2.0.0', '2.5.0', APP_VERSION, LATER_PATCH])('accepts version stamp %s', async (version) => {
      expect(await refusal({ fileType: 'FULL_CHARACTER_SHEET', version })).toBe('accepted');
   });

   it('accepts an item without a type and a container without lists', async () => {
      expect(await refusal({ fileType: 'FOLDER', content: folder(undefined) })).toBe('accepted');
      expect(await refusal({ fileType: 'FOLDER', content: { id: 'f', name: 'Empty' } })).toBe('accepted');
   });
});

describe('files this version cannot read', () => {
   it.each(['CONTAINER', 'WORLD', 'constructor', 7])('refuses unknown type %s and stores nothing', async (fileType) => {
      expect(await refusal({ fileType, assets: { hash: asset } })).toBe(typeof fileType === 'string' ? KEEP : UNKNOWN);
      expect(await drawerDatabase.assets.count()).toBe(0);
   });

   it('refuses a container holding an unknown type at any depth', async () => {
      expect(await refusal({ fileType: 'FOLDER', content: folder('CONTAINER') })).toBe(KEEP);
      expect(await refusal({ fileType: 'FOLDER', content: folder('CONTAINER', 3) })).toBe(KEEP);
      expect(await refusal({ fileType: 'FULL_DRAWER', content: { rootItems: [item('CONTAINER')], folders: [] } })).toBe(KEEP);
   });

   it.each([NEXT_MINOR, `${NEXT_MINOR}-beta.1`, NEXT_MAJOR])('refuses a file from version %s and stores nothing', async (version) => {
      expect(await refusal({ fileType: 'NOTE', version, assets: { hash: asset } })).toBe(KEEP);
      expect(await refusal({ fileType: 'CONTAINER', version })).toBe(KEEP);
      expect(await drawerDatabase.assets.count()).toBe(0);
   });

   it.each(SETTINGS_TYPES)('never says the Drawer keeps %s', async (fileType) => {
      expect(await refusal({ fileType, version: NEXT_MAJOR })).toBe(NEWER_FILE);
   });

   it('says what the file is, for the Drawer to note', async () => {
      const error = await read({ fileType: 'WORLD', version: NEXT_MAJOR }).catch((reason: unknown) => reason);
      expect((error as IncompatibleFileError).keptSource).toEqual({ sourceType: 'WORLD', sourceVersion: NEXT_MAJOR });
      const unstamped = await read({ fileType: 'WORLD', version: undefined }).catch((reason: unknown) => reason);
      expect((unstamped as IncompatibleFileError).keptSource).toEqual({ sourceType: 'WORLD', sourceVersion: null });
   });

   it('keeps the general message for a damaged file', async () => {
      const error = await importFromFile(new File(['{'], 'broken.cotm')).catch((reason: unknown) => reason);
      expect(importErrorKey(error)).toBe('Notifications.general.importFailed');
      expect(importErrorKey(error, 'Notifications.pdf.markupInvalid')).toBe('Notifications.pdf.markupInvalid');
   });
});
