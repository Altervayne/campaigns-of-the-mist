// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { useDrawerFileImport } from './useDrawerFileImport';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { APP_VERSION } from '@/lib/config';

// -- Type Imports --
import type { ChangeEvent } from 'react';

const card = (cardType: string) => ({ id: 'c', title: 'Card', cardType, details: { game: 'LEGENDS' } });
const tracker = (trackerType: string) => ({ id: 't', name: 'Tracker', trackerType });

/** Minimal content for every type the drawer files as an item. */
const ITEM_CONTENT: Record<string, object> = {
   CHARACTER_CARD: card('CHARACTER_CARD'),
   CHARACTER_THEME: card('CHARACTER_THEME'),
   GROUP_THEME: card('GROUP_THEME'),
   LOADOUT_THEME: card('LOADOUT_THEME'),
   IMAGE_CARD: card('IMAGE_CARD'),
   CHALLENGE_CARD: card('CHALLENGE_CARD'),
   STATUS_TRACKER: tracker('STATUS'),
   STORY_TAG_TRACKER: tracker('STORY_TAG'),
   STORY_THEME_TRACKER: tracker('STORY_THEME'),
   POST_IT: { id: 'p', text: 'Post-it' },
   JOURNAL: { id: 'j', title: 'Journal', pages: [] },
   NOTE: { id: 'n', title: 'Note', body: '' },
   ROLL_TABLE: { id: 'r', title: 'Table', rows: [] },
   FULL_CHARACTER_SHEET: { id: 'ch', name: 'Hero', game: 'LEGENDS', cards: [], trackers: { statuses: [], storyTags: [], storyThemes: [] } },
   FULL_BOARD: { id: 'b', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, items: [] },
};

/** The first import opens the database, which can take over the default second on a busy machine. */
const PATIENT = { timeout: 4000 };

async function importEnvelope(envelope: object): Promise<void> {
   const { result } = renderHook(() => useDrawerFileImport(null));
   const file = new File([JSON.stringify({ game: 'LEGENDS', version: APP_VERSION, ...envelope })], 'scratch.cotm');
   await act(async () => {
      await result.current.handleFileSelected({ target: { files: [file] } } as unknown as ChangeEvent<HTMLInputElement>);
   });
   await waitFor(() => expect(toast.success.mock.calls.length + toast.error.mock.calls.length).toBe(1), PATIENT);
}

const countRows = async () => ({ items: await drawerDatabase.items.count(), folders: await drawerDatabase.folders.count() });

beforeEach(async () => {
   // jsdom's `File` cannot read its own bytes.
   File.prototype.arrayBuffer = async () => new ArrayBuffer(4);
   vi.clearAllMocks();
   vi.spyOn(console, 'error').mockImplementation(() => {});
   await drawerDatabase.items.clear();
   await drawerDatabase.folders.clear();
});
afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
});

describe('useDrawerFileImport', () => {
   it.each(Object.keys(ITEM_CONTENT))('files %s', async (fileType) => {
      await importEnvelope({ fileType, content: ITEM_CONTENT[fileType] });

      expect(toast.error).not.toHaveBeenCalled();
      await waitFor(async () => expect((await drawerDatabase.items.toArray()).map((row) => row.type)).toEqual([fileType]), PATIENT);
   });

   it.each(['FOLDER', 'FULL_DRAWER'])('files %s with everything in it', async (fileType) => {
      const items = Object.entries(ITEM_CONTENT).map(([type, content]) => ({ id: type, name: type, game: 'NEUTRAL', type, content }));
      const content = fileType === 'FOLDER' ? { id: 'f', name: 'Folder', items, folders: [] } : { rootItems: items, folders: [] };
      await importEnvelope({ fileType, content });

      expect(toast.error).not.toHaveBeenCalled();
      await waitFor(async () => expect(await countRows()).toEqual({ items: items.length, folders: 1 }), PATIENT);
   });

   it.each([
      ['a file of app settings', { fileType: 'CUSTOM_THEME', version: '99.0.0', content: { id: 'x' } }, 'importFailedNewerVersion'],
      ['what stands for a kept file', { fileType: 'KEPT_FILE', content: { payloadHash: 'a' } }, 'importFailed'],
   ])('refuses %s with nothing written', async (_label, envelope, key) => {
      await importEnvelope(envelope);

      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(`Notifications.general.${key}`);
      expect(await countRows()).toEqual({ items: 0, folders: 0 });
   });

   it.each([
      ['an unknown type', { fileType: 'CONTAINER', content: { id: 'x' } }],
      ['a folder holding an unknown type', { fileType: 'FOLDER', content: { id: 'f', name: 'F', folders: [], items: [{ id: 'i', type: 'CONTAINER', content: {} }] } }],
      ['a newer file', { fileType: 'NOTE', version: '99.0.0', content: ITEM_CONTENT.NOTE }],
   ])('keeps %s as one item', async (_label, envelope) => {
      await importEnvelope(envelope);

      expect(toast.success).toHaveBeenCalledWith('Notifications.drawer.fileKept');
      expect((await drawerDatabase.items.toArray()).map(({ type, name }) => [type, name])).toEqual([['KEPT_FILE', 'scratch']]);
      expect(await countRows()).toEqual({ items: 1, folders: 0 });
   });
});
