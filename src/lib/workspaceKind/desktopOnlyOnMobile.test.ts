// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { importBoard, loadBoard } from '@/lib/board/boardRepository';
import { importNote } from '@/lib/notes/noteRepository';
import { disposeNoteInstance, getNoteInstanceIds } from '@/lib/notes/noteStoreRegistry';
import { __resetMobileKeepAliveForTest, runCharacterBoot, useTabManagerStore } from '@/lib/character/tabManagerStore';
import { writeWorkspace } from '@/lib/character/workspaceSession';
import { createRegionWithChild } from '@/lib/maps/mapRegionRepository';
import { getMap, putMapNode } from '@/lib/maps/mapRepository';
import { getPdf, importPdf } from '@/lib/pdf/pdfRepository';
import { getWorkspaceKind } from './registry';
import * as deviceTypeModule from '@/hooks/useDeviceType';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';
import type { MapNode } from '@/lib/types/map';

/* A board, pdf or map tab a phone inherits from a wider window: it stays in the list, never loads, and keeps its row. */

const NOTES: OpenTab[] = [{ id: 'n1', type: 'note' }, { id: 'n2', type: 'note' }];
const MAP_NODE: MapNode = { id: 'm1', name: 'Atlas', parentMapId: null, order: 0, imageAssetHash: null, dims: null, viewport: null, createdAt: 1, updatedAt: 1 };
const manager = () => useTabManagerStore.getState();

beforeEach(async () => {
   const store = new Map<string, string>();
   (globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> }).localStorage = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => void store.set(key, value),
      removeItem: (key) => void store.delete(key),
   };
   vi.spyOn(deviceTypeModule, 'getEffectiveDeviceType').mockReturnValue('mobile');
   __resetMobileKeepAliveForTest();
   await Promise.all([drawerDatabase.notes, drawerDatabase.boards, drawerDatabase.boardItems, drawerDatabase.pdfDocs, drawerDatabase.maps, drawerDatabase.mapRegions, drawerDatabase.items].map((table) => table.clear()));
   await importBoard({ id: 'b1', name: 'Docks', viewport: { x: 0, y: 0, zoom: 1 }, drawerItemId: null, nextLayerSeq: 1, items: [] });
   await importPdf({ id: 'p1', title: 'Rules', assetHash: 'hash', coverAssetHash: null, pageCount: 4 }, null);
   await putMapNode({ ...MAP_NODE });
   await createRegionWithChild('m1', { kind: 'rect' }, { x: 0, y: 0, scaleX: 10, scaleY: 10, rotation: 0 });
   for (const { id } of NOTES) await importNote({ id, title: id, body: '' }, null);
});

afterEach(() => {
   vi.restoreAllMocks();
   getNoteInstanceIds().forEach(disposeNoteInstance);
   useTabManagerStore.setState({ openTabs: [], activeTabId: null });
});

const boot = async (openTabs: OpenTab[], activeId: string) => {
   writeWorkspace({ openTabs, activeId });
   await runCharacterBoot();
};

describe.each([
   { TAB: { id: 'b1', type: 'board' } as OpenTab, readRow: () => loadBoard('b1') as Promise<unknown> },
   { TAB: { id: 'p1', type: 'pdf' } as OpenTab, readRow: () => getPdf('p1') as Promise<unknown> },
   ...(hasItemFeature('MAP') ? [{ TAB: { id: 'm1', type: 'map', title: 'Atlas' } as OpenTab, readRow: () => getMap('m1') as Promise<unknown> }] : []),
])('a $TAB.type tab', ({ TAB, readRow }) => {
   const liveIds = () => getWorkspaceKind(TAB.type)!.instanceIds();

   it('boots to the menu when one was active, and keeps its tab', async () => {
      await boot([TAB, NOTES[0]], TAB.id);
      expect(manager().activeTabId).toBeNull();
      expect(manager().openTabs.map((tab) => tab.id)).toEqual([TAB.id, 'n1']);
      expect(liveIds()).toEqual([]);
   });

   it('does not switch to one', async () => {
      await boot([NOTES[0], TAB], 'n1');
      await manager().actions.mobileSetActiveTab(TAB.id);
      expect(manager().activeTabId).toBe('n1');
      expect(liveIds()).toEqual([]);
   });

   it('skips one when it picks the tab to land on', async () => {
      await boot([NOTES[0], TAB, NOTES[1]], 'n1');
      await manager().actions.mobileCloseTab('n1');
      expect(manager().activeTabId).toBe('n2');
   });

   it('leaves one out of the unsaved flags', async () => {
      await boot([NOTES[0], TAB], 'n1');
      await manager().actions.refreshMobileDirtyFlags();
      expect(manager().openTabs.find((tab) => tab.id === TAB.id)).toEqual(TAB);
   });

   it('drops its tab without deleting its row', async () => {
      await boot([NOTES[0], TAB], 'n1');
      await manager().actions.mobileCloseTab(TAB.id);
      expect(manager().openTabs.map((tab) => tab.id)).toEqual(['n1']);
      expect(await readRow()).toBeDefined();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(await readRow()).toBeDefined();
      expect(await drawerDatabase.mapRegions.count()).toBe(1);
   });
});
