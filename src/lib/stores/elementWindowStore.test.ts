// -- Testing Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { ownedBy, useElementWindowStore } from './elementWindowStore';

// -- Type Imports --
import type { ElementAddress } from '@/lib/elementWindow/elementAddress';

const drawer = (itemId: string): ElementAddress => ({ kind: 'drawerItem', itemId });
const card = (characterId: string, cardId: string): ElementAddress => ({ kind: 'characterCard', characterId, cardId });

const state = () => useElementWindowStore.getState();
const open = (address: ElementAddress, label = 'W') => state().actions.open(address, { label });
const keys = () => state().windows.map((entry) => entry.key);

beforeEach(() => {
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
});

describe('open', () => {
   it('adds a window, makes it active and reports creation', () => {
      const result = open(drawer('a'));
      expect(result).toMatchObject({ key: 'drawerItem:a', created: true, evicted: null });
      expect(keys()).toEqual(['drawerItem:a']);
      expect(state().activeKey).toBe('drawerItem:a');
   });

   it('focuses and flashes instead of duplicating, bumping the nonce on every reopen', () => {
      open(drawer('a'));
      open(drawer('b'));
      const again = open(drawer('a'));
      expect(again.created).toBe(false);
      expect(keys()).toEqual(['drawerItem:b', 'drawerItem:a']);
      expect(state().flashNonces['drawerItem:a']).toBe(1);
      open(drawer('a'));
      expect(state().flashNonces['drawerItem:a']).toBe(2);
   });

   it('evicts the oldest unfocused window at the cap and reports it', () => {
      for (const id of ['a', 'b', 'c', 'd', 'e']) open(drawer(id));
      const result = open(drawer('f'));
      expect(result.evicted?.key).toBe('drawerItem:a');
      expect(keys()).toEqual(['drawerItem:b', 'drawerItem:c', 'drawerItem:d', 'drawerItem:e', 'drawerItem:f']);
   });

   it('keeps the focused window when it is the oldest', () => {
      for (const id of ['a', 'b', 'c', 'd', 'e']) open(drawer(id));
      state().actions.focus('drawerItem:a');
      const result = open(drawer('f'));
      expect(result.evicted?.key).toBe('drawerItem:b');
      expect(keys()).toContain('drawerItem:a');
   });

   it('drops the undo registration of an evicted window', () => {
      open(drawer('a'));
      state().actions.registerUndoTarget('drawerItem:a', { canUndo: () => true, canRedo: () => false, undo: () => {}, redo: () => {} });
      for (const id of ['b', 'c', 'd', 'e']) open(drawer(id));
      open(drawer('f'));
      expect(state().undoTargets['drawerItem:a']).toBeUndefined();
   });
});

describe('close', () => {
   it('clears activeKey when the active window closes and keeps it otherwise', () => {
      open(drawer('a'));
      open(drawer('b'));
      state().actions.close('drawerItem:a');
      expect(state().activeKey).toBe('drawerItem:b');
      state().actions.close('drawerItem:b');
      expect(state().activeKey).toBeNull();
   });

   it('is a no-op for an unknown key', () => {
      open(drawer('a'));
      const before = state().windows;
      state().actions.close('nope');
      expect(state().windows).toBe(before);
   });
});

describe('closeWhere', () => {
   it('closes only the windows of one owner and returns them', () => {
      open(card('c1', 'k1'));
      open(card('c2', 'k2'));
      open(drawer('d'));
      open(card('c1', 'k3'));
      const closed = state().actions.closeWhere(ownedBy('c1'));
      expect(closed.map((entry) => entry.key).sort()).toEqual(['characterCard:c1:k1', 'characterCard:c1:k3']);
      expect(keys()).toEqual(['characterCard:c2:k2', 'drawerItem:d']);
   });

   it('never matches drawer windows', () => {
      open(drawer('d'));
      expect(state().actions.closeWhere(ownedBy('d'))).toEqual([]);
   });
});

describe('rebind', () => {
   it('re-addresses a window in place, keeping its slot, open order, active state and flash count', () => {
      open(drawer('a'));
      open(drawer('b'));
      open(drawer('a'));
      const before = state().windows.find((entry) => entry.key === 'drawerItem:a')!;
      state().actions.registerUndoTarget('drawerItem:a', { canUndo: () => true, canRedo: () => false, undo: () => {}, redo: () => {} });

      expect(state().actions.rebind('drawerItem:a', drawer('c'))).toBe('drawerItem:c');
      expect(keys()).toEqual(['drawerItem:b', 'drawerItem:c']);
      const after = state().windows[1];
      expect(after.openedAt).toBe(before.openedAt);
      expect(after.address).toEqual(drawer('c'));
      expect(state().activeKey).toBe('drawerItem:c');
      expect(state().undoTargets['drawerItem:a']).toBeUndefined();
      expect(state().flashNonces['drawerItem:a']).toBeUndefined();
      expect(state().flashNonces['drawerItem:c']).toBe(1);
   });

   it('keeps the handoff on the re-addressed entry', () => {
      open(drawer('a'));
      const handoff = { rect: { x: 40, y: 60, width: 274, height: 173 }, unlocked: true };
      state().actions.rebind('drawerItem:a', drawer('c'), handoff);
      expect(state().windows[0].handoff).toEqual(handoff);
      expect(state().windows[0].key).toBe('drawerItem:c');
   });

   it('focuses the window already showing the address and leaves the caller as it was', () => {
      open(drawer('a'));
      open(drawer('b'));
      expect(state().actions.rebind('drawerItem:b', drawer('a'))).toBe('drawerItem:a');
      expect(keys()).toEqual(['drawerItem:b', 'drawerItem:a']);
      expect(state().activeKey).toBe('drawerItem:a');
      expect(state().flashNonces['drawerItem:a']).toBe(1);
   });

   it('returns null for a window that is not open', () => {
      open(drawer('a'));
      const before = state().windows;
      expect(state().actions.rebind('nope', drawer('c'))).toBeNull();
      expect(state().windows).toBe(before);
   });
});

describe('closeAll, focus, labels, undo targets', () => {
   it('closeAll empties the set and clears the active window', () => {
      open(drawer('a'));
      open(drawer('b'));
      expect(state().actions.closeAll()).toHaveLength(2);
      expect(state().windows).toEqual([]);
      expect(state().activeKey).toBeNull();
   });

   it('focus brings a window to front and marks it active', () => {
      open(drawer('a'));
      open(drawer('b'));
      state().actions.focus('drawerItem:a');
      expect(keys()).toEqual(['drawerItem:b', 'drawerItem:a']);
      expect(state().activeKey).toBe('drawerItem:a');
   });

   it('setActive ignores unknown keys and accepts null', () => {
      open(drawer('a'));
      state().actions.setActive('nope');
      expect(state().activeKey).toBe('drawerItem:a');
      state().actions.setActive(null);
      expect(state().activeKey).toBeNull();
   });

   it('setLabel renames in place', () => {
      open(drawer('a'), 'Old');
      state().actions.setLabel('drawerItem:a', 'New');
      expect(state().windows[0].label).toBe('New');
   });

   it('registers and clears an undo target, ignoring closed windows', () => {
      const target = { canUndo: () => true, canRedo: () => false, undo: () => {}, redo: () => {} };
      open(drawer('a'));
      state().actions.registerUndoTarget('drawerItem:a', target);
      expect(state().undoTargets['drawerItem:a']).toBe(target);
      state().actions.registerUndoTarget('drawerItem:a', null);
      expect(state().undoTargets['drawerItem:a']).toBeUndefined();
      state().actions.registerUndoTarget('ghost', target);
      expect(state().undoTargets.ghost).toBeUndefined();
   });
});
