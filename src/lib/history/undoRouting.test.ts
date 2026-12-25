// -- Testing Imports --
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Undo routing precedence: the active element window answers first (its handlers, or a consumed keystroke
 * when view-only), then drawer, pdf, board, map, character. Each context is a spy so a test can assert that
 * nothing else moved.
 */

const mocks = vi.hoisted(() => {
   const calls: string[] = [];
   const track = (name: string) => () => { calls.push(name); };
   return {
      calls,
      track,
      drawerCanUndo: false,
      drawerCanRedo: false,
      pdf: null as null | { undoStack: number[]; redoStack: number[] },
      board: null as null | { canUndo: boolean; canRedo: boolean },
      mapActive: false,
      mapCanUndo: false,
      mapCanRedo: false,
      character: null as null | { pastStates: number[]; futureStates: number[] },
   };
});

vi.mock('@/lib/drawer/drawerCommandEngine', () => ({
   drawerCommandEngine: { canUndo: () => mocks.drawerCanUndo, canRedo: () => mocks.drawerCanRedo },
}));
vi.mock('@/lib/stores/drawerStore', () => ({
   useDrawerStore: {
      getState: () => ({ actions: { undoDrawer: mocks.track('drawer.undo'), redoDrawer: mocks.track('drawer.redo') } }),
   },
}));
vi.mock('@/lib/pdf/pdfStoreRegistry', () => ({
   getActivePdfStore: () => mocks.pdf && {
      getState: () => ({ ...mocks.pdf, actions: { undo: mocks.track('pdf.undo'), redo: mocks.track('pdf.redo') } }),
   },
}));
vi.mock('@/lib/board/boardStoreRegistry', () => ({
   getActiveBoardStore: () => mocks.board && {
      getState: () => ({ ...mocks.board, actions: { undo: mocks.track('board.undo'), redo: mocks.track('board.redo') } }),
   },
}));
vi.mock('@/lib/stores/mapStore', () => ({
   useMapStore: {
      getState: () => ({
         activeMapId: mocks.mapActive ? 'm1' : null,
         actions: { undo: mocks.track('map.undo'), redo: mocks.track('map.redo') },
      }),
   },
   activeEngineForRouting: () => ({ canUndo: () => mocks.mapCanUndo, canRedo: () => mocks.mapCanRedo }),
}));
vi.mock('@/lib/character/characterStoreRegistry', () => ({
   getActiveCharacterStore: () => mocks.character && {
      temporal: {
         getState: () => ({ ...mocks.character, undo: mocks.track('character.undo'), redo: mocks.track('character.redo') }),
      },
   },
}));

import { hasItemFeature } from '@/features/itemFeature';
import { canRedoActiveContext, canUndoActiveContext, redoActiveContext, undoActiveContext } from './undoRouting';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { createCharacterStore } from '@/lib/stores/characterStore';
import { characterUndoTarget } from '@/lib/elementWindow/characterUndoTarget';

const hasMaps = hasItemFeature('MAP');
const WINDOW_KEY = 'drawerItem:a';

function openWindow(target: { canUndo: boolean; canRedo: boolean } | null) {
   const { open, registerUndoTarget } = useElementWindowStore.getState().actions;
   open({ kind: 'drawerItem', itemId: 'a' }, { label: 'A' });
   if (target) {
      registerUndoTarget(WINDOW_KEY, {
         canUndo: () => target.canUndo,
         canRedo: () => target.canRedo,
         undo: mocks.track('window.undo'),
         redo: mocks.track('window.redo'),
      });
   }
}

/** Every context present and able to move, with the drawer holding focus. */
function armEverything() {
   mocks.drawerCanUndo = mocks.drawerCanRedo = true;
   mocks.pdf = { undoStack: [1], redoStack: [1] };
   mocks.board = { canUndo: true, canRedo: true };
   mocks.mapActive = mocks.mapCanUndo = mocks.mapCanRedo = true;
   mocks.character = { pastStates: [1, 2], futureStates: [1] };
   useAppGeneralStateStore.setState({ lastModifiedStore: 'drawer', isDrawerOpen: true });
}

beforeEach(() => {
   mocks.calls.length = 0;
   mocks.drawerCanUndo = mocks.drawerCanRedo = false;
   mocks.pdf = null;
   mocks.board = null;
   mocks.mapActive = mocks.mapCanUndo = mocks.mapCanRedo = false;
   mocks.character = null;
   useAppGeneralStateStore.setState({ lastModifiedStore: null, isDrawerOpen: false });
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
});

describe('undo routing with an active element window', () => {
   it('sends undo and redo to the window and touches nothing else', () => {
      armEverything();
      openWindow({ canUndo: true, canRedo: true });
      undoActiveContext();
      redoActiveContext();
      expect(mocks.calls).toEqual(['window.undo', 'window.redo']);
   });

   it('reports availability from the window handlers', () => {
      armEverything();
      openWindow({ canUndo: true, canRedo: false });
      expect(canUndoActiveContext()).toBe(true);
      expect(canRedoActiveContext()).toBe(false);
   });

   it('does nothing when the window has no history, without falling through', () => {
      armEverything();
      openWindow({ canUndo: false, canRedo: false });
      undoActiveContext();
      redoActiveContext();
      expect(mocks.calls).toEqual([]);
   });

   it('consumes the keystroke for a view-only window', () => {
      armEverything();
      openWindow(null);
      undoActiveContext();
      redoActiveContext();
      expect(mocks.calls).toEqual([]);
      expect(canUndoActiveContext()).toBe(false);
      expect(canRedoActiveContext()).toBe(false);
   });

   it('reverts the owner of a live window, not the active character', () => {
      armEverything();
      const owner = createCharacterStore();
      owner.getState().actions.createCharacter('LEGENDS');
      owner.getState().actions.addStatus('bleeding');
      const { open, registerUndoTarget } = useElementWindowStore.getState().actions;
      const { key } = open({ kind: 'characterTracker', characterId: 'owner', slot: 'statuses', trackerId: 't1' }, { label: 'bleeding' });
      registerUndoTarget(key, characterUndoTarget(() => owner));

      expect(canUndoActiveContext()).toBe(true);
      undoActiveContext();
      expect(owner.getState().character!.trackers.statuses).toHaveLength(0);
      expect(canUndoActiveContext()).toBe(false);
      redoActiveContext();
      expect(owner.getState().character!.trackers.statuses).toHaveLength(1);
      expect(mocks.calls).toEqual([]);
   });

   it('hands back to the normal routing once focus leaves every window', () => {
      armEverything();
      openWindow(null);
      useElementWindowStore.getState().actions.setActive(null);
      undoActiveContext();
      expect(mocks.calls).toEqual(['drawer.undo']);
   });
});

describe('undo routing with no active element window', () => {
   it('prefers the drawer when it is open and last modified', () => {
      armEverything();
      undoActiveContext();
      redoActiveContext();
      expect(mocks.calls).toEqual(['drawer.undo', 'drawer.redo']);
   });

   it('falls to pdf, then board, then map, then character', () => {
      armEverything();
      useAppGeneralStateStore.setState({ lastModifiedStore: null, isDrawerOpen: false });

      undoActiveContext();
      mocks.pdf = null;
      undoActiveContext();
      mocks.board = null;
      undoActiveContext();
      mocks.mapActive = false;
      undoActiveContext();
      expect(mocks.calls).toEqual(['pdf.undo', 'board.undo', hasMaps ? 'map.undo' : 'character.undo', 'character.undo']);
   });

   it.runIf(hasMaps)('lets an active map own the context even without history', () => {
      mocks.mapActive = true;
      mocks.character = { pastStates: [1, 2], futureStates: [1] };
      undoActiveContext();
      expect(mocks.calls).toEqual([]);
   });

   it('does nothing with no context at all', () => {
      undoActiveContext();
      redoActiveContext();
      expect(canUndoActiveContext()).toBe(false);
      expect(mocks.calls).toEqual([]);
   });

   it('needs more than the initial snapshot for a character undo', () => {
      mocks.character = { pastStates: [1], futureStates: [] };
      undoActiveContext();
      redoActiveContext();
      expect(mocks.calls).toEqual([]);
   });
});
