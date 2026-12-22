// -- Library Imports --
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * The map branch of the close check: a map in the drawer has nothing to lose, and one that is not asks when it
 * has content or its image is still being imported.
 */

const mocks = vi.hoisted(() => ({
   itemIds: vi.fn(async () => new Map<string, string>()),
   shouldWarn: vi.fn(async (_id: string, importing: boolean) => importing),
   map: { activeMapId: null as string | null, importing: false },
}));

vi.mock('@/lib/drawer/drawerRepository', () => ({ getMapItemIdMap: mocks.itemIds }));
vi.mock('@/lib/maps/mapDrawerItem', () => ({ shouldWarnOnTransientMapClose: mocks.shouldWarn }));
vi.mock('@/lib/stores/mapStore', () => ({ useMapStore: { getState: () => mocks.map } }));
vi.mock('@/lib/character/characterStoreRegistry', () => ({ peekInstance: () => undefined }));
vi.mock('@/lib/board/boardStoreRegistry', () => ({ peekBoardInstance: () => undefined }));
vi.mock('@/lib/notes/noteStoreRegistry', () => ({ peekNoteInstance: () => undefined }));
vi.mock('@/lib/character/characterRepository', () => ({ getCharacter: vi.fn() }));
vi.mock('@/lib/board/boardRepository', () => ({ loadBoard: vi.fn() }));
vi.mock('@/lib/notes/noteRepository', () => ({ getNote: vi.fn() }));
vi.mock('./deriveUnsavedFlag', () => ({ deriveUnsavedFlag: vi.fn(), drawerItemExists: vi.fn() }));

import { hasUnsavedWork } from './hasUnsavedWork';

const map = { id: 'm1', type: 'map' } as const;

beforeEach(() => {
   vi.clearAllMocks();
   mocks.map = { activeMapId: null, importing: false };
});

describe('hasUnsavedWork for a map', () => {
   it('never asks for a map in the drawer', async () => {
      mocks.itemIds.mockResolvedValueOnce(new Map([['m1', 'item-1']]));
      expect(await hasUnsavedWork(map)).toBe(false);
      expect(mocks.shouldWarn).not.toHaveBeenCalled();
   });

   it('asks for a map outside the drawer that has content', async () => {
      mocks.shouldWarn.mockResolvedValueOnce(true);
      expect(await hasUnsavedWork(map)).toBe(true);
   });

   it('closes an empty map, and asks while its own image is importing', async () => {
      expect(await hasUnsavedWork(map)).toBe(false);
      mocks.map = { activeMapId: 'other', importing: true };
      expect(await hasUnsavedWork(map)).toBe(false);
      mocks.map = { activeMapId: 'm1', importing: true };
      expect(await hasUnsavedWork(map)).toBe(true);
   });

   it('asks when the check itself fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mocks.itemIds.mockRejectedValueOnce(new Error('closed'));
      expect(await hasUnsavedWork(map)).toBe(true);
   });
});
