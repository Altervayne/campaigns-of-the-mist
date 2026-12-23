// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { collectReferencedAssetHashes } from '@/lib/assets/collectReferencedAssetHashes';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { disposeBoardInstance, getBoardInstanceIds, getOrCreateBoardInstance } from '@/lib/board/boardStoreRegistry';
import { prepareImportedBoard } from '@/lib/board/importBoardReferencedCharacters';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { harmonizeData } from '@/lib/harmonization';
import { exportToFile, importFromFile } from '@/lib/utils/export-import';
import { getCharacter } from './characterRepository';
import { discardPersistenceHandle } from './characterPersistence';
import { disposeInstance, getCharacterInstanceIds, getOrCreateInstance } from './characterStoreRegistry';
import { filledCard, filledTracker, withValue } from './componentShapeFixtures';
import { reIdCharacterAggregate } from './reIdCharacterAggregate';
import { runCharacterBoot, useTabManagerStore } from './tabManagerStore';
import { writeWorkspace } from './workspaceSession';

// -- Type Imports --
import type { ExportableContent, ExportableItemType } from '@/lib/utils/export-import';
import type { Board } from '@/lib/types/board';
import type { Card, Character, StatusTracker, StoryThemeTracker } from '@/lib/types/character';
import type { OpenTab } from './tabManagerStore';

/*
 * A file holding damaged cards and trackers, taken through export, open, edit, save and reload over the real
 * database: every step goes through, and each damaged item comes out as it went in.
 */

const damaged = {
   hero: withValue(filledCard('CHARACTER_CARD', 'LEGENDS'), 'details', null) as Card,
   theme: withValue(filledCard('CHARACTER_THEME', 'LEGENDS'), 'details.powerTags') as Card,
   status: withValue(filledTracker('STATUS'), 'tiers') as StatusTracker,
   storyTheme: withValue(filledTracker('STORY_THEME'), 'mainTag', null) as StoryThemeTracker,
};
const character: Character = {
   id: 'c1', name: 'Hero', game: 'LEGENDS', journals: [], cards: [damaged.hero, damaged.theme],
   sheetLayout: [damaged.hero, damaged.theme].map(({ id }) => ({ kind: 'card', id })),
   trackers: { statuses: [damaged.status], storyTags: [], storyThemes: [damaged.storyTheme] },
};
const board = {
   id: 'b1', name: 'Board', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1,
   items: [damaged.hero, damaged.theme, damaged.status].map((data, index) => {
      const kind = 'cardType' in data ? 'card' : 'tracker';
      return { id: `i${index}`, kind, x: 0, y: 0, width: 250, height: 600, z: index, content: { kind, mode: 'copy', data } };
   }),
} as unknown as Board;

/** The item without the ids a copy is given afresh. */
const withoutIds = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, entry) => (key === 'id' ? undefined : entry)));

/** Exports `content` for real and reads the downloaded file back in. */
async function throughFile(content: ExportableContent, type: ExportableItemType): Promise<unknown> {
   let blob: Blob | null = null;
   vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (value: Blob) => { blob = value; return 'blob:'; }, revokeObjectURL: () => {} }));
   vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
   await exportToFile(content, type, 'LEGENDS', 'file');
   const file = await importFromFile(new File([blob!], 'file.cotm'));
   return harmonizeData(file.content as object, type);
}

/** Drops every live instance and boots over the stored rows. */
async function reload(tab: OpenTab): Promise<void> {
   for (const id of getCharacterInstanceIds()) { discardPersistenceHandle(id); disposeInstance(id); }
   getBoardInstanceIds().forEach(disposeBoardInstance);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
   writeWorkspace({ openTabs: [tab], activeId: tab.id });
   await runCharacterBoot();
}

beforeEach(async () => {
   await Promise.all([drawerDatabase.characters, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.items].map((table) => table.clear()));
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});
afterEach(() => {
   vi.unstubAllGlobals();
   vi.restoreAllMocks();
});

describe('a character file holding damaged items', () => {
   it('opens, takes an edit, saves and reloads with each of them as it was', async () => {
      const opened = reIdCharacterAggregate(await throughFile(character, 'FULL_CHARACTER_SHEET') as Character);
      useTabManagerStore.getState().actions.openCharacterTab(opened);
      const { actions } = getOrCreateInstance(opened.id).getState();
      actions.updateCharacterName('Renamed');
      actions.addStatus('Fresh');
      await vi.waitFor(async () => expect((await getCharacter(opened.id))?.character.name).toBe('Renamed'), { timeout: 5000 });

      await reload({ id: opened.id, type: 'character' });

      const { cards, trackers } = getOrCreateInstance(opened.id).getState().character!;
      expect(withoutIds(cards)).toEqual(withoutIds(character.cards));
      expect(withoutIds(trackers.statuses[0])).toEqual(withoutIds(damaged.status));
      expect(withoutIds(trackers.storyThemes)).toEqual(withoutIds(character.trackers.storyThemes));
      expect(trackers.statuses).toHaveLength(2);
      await expect(collectReferencedAssetHashes()).resolves.toBeInstanceOf(Set);
   });
});

describe('a board file holding damaged items', () => {
   it('opens, takes a move, saves and reloads with each of them as it was', async () => {
      const prepared = await prepareImportedBoard(await throughFile(board, 'FULL_BOARD') as Board, undefined, 'Imported');
      await importBoard(prepared);
      await useTabManagerStore.getState().actions.openBoardTab(prepared.id);
      const store = getOrCreateBoardInstance(prepared.id);
      const [moved] = Object.values(store.getState().items);
      await store.getState().actions.moveItem(moved.id, { x: 40, y: 0 });

      await reload({ id: prepared.id, type: 'board' });

      const stored = await loadBoard(prepared.id);
      expect(stored!.items.find(({ id }) => id === moved.id)!.x).toBe(40);
      const contents = Object.values(getOrCreateBoardInstance(prepared.id).getState().items).sort((a, b) => a.z - b.z).map(({ content }) => (content as { data: unknown }).data);
      expect(withoutIds(contents)).toEqual(withoutIds([damaged.hero, damaged.theme, damaged.status]));
      await expect(collectReferencedAssetHashes()).resolves.toBeInstanceOf(Set);
   });
});
