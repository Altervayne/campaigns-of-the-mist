// -- Other Library Imports --
import { create } from 'zustand';

// -- Utils Imports --
import { addressKey, ownerIdOf } from '@/lib/elementWindow/elementAddress';
import {
   addOrFocus,
   moveToFront,
   remove,
   removeWhere,
   ELEMENT_WINDOW_CAP,
} from '@/lib/elementWindow/elementWindowStack';

// -- Type Imports --
import type { ElementAddress } from '@/lib/elementWindow/elementAddress';
import type { UndoTarget } from '@/lib/elementWindow/elementWindowUndo';

/** Viewport rect of the element a window opens beside. */
export type ElementWindowAnchor = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>;

/** Where and how a window re-bound to another kind of record starts, since that swaps its body for a new one. */
export interface ElementWindowHandoff {
   /** The window's on-screen rect at rebind; the new body seeds its position from it and keeps its size until it loads. */
   rect: { x: number; y: number; width: number; height: number } | null;
   unlocked: boolean;
}

export interface ElementWindowEntry {
   key: string;
   address: ElementAddress;
   label: string;
   anchor: ElementWindowAnchor | null;
   openedAt: number;
   handoff?: ElementWindowHandoff;
}

export interface OpenElementWindowOptions {
   label: string;
   anchor?: ElementWindowAnchor | null;
}

export interface OpenElementWindowResult {
   key: string;
   /** False when the address already had a window and it was focused instead. */
   created: boolean;
   /** The window closed to stay within the cap, or null. */
   evicted: ElementWindowEntry | null;
}

interface ElementWindowState {
   /** Open windows, front-most last. */
   windows: ElementWindowEntry[];
   /** The window holding focus, or null when focus is outside every window. */
   activeKey: string | null;
   /** Per-key attention-ring nonce, bumped when a window is reopened. */
   flashNonces: Record<string, number>;
   /** Undo handlers of the mounted windows that can be edited; view-only windows have none. */
   undoTargets: Record<string, UndoTarget>;
   actions: {
      /** Opens a window for the address, or focuses and flashes the existing one. */
      open: (address: ElementAddress, options: OpenElementWindowOptions) => OpenElementWindowResult;
      /** Brings a window to front and makes it active. */
      focus: (key: string) => void;
      close: (key: string) => void;
      /** Closes every window matching the predicate; returns the closed entries. */
      closeWhere: (predicate: (entry: ElementWindowEntry) => boolean) => ElementWindowEntry[];
      /** Closes every window; returns the closed entries. */
      closeAll: () => ElementWindowEntry[];
      /** Marks the window holding focus (null when focus left every window). */
      setActive: (key: string | null) => void;
      setLabel: (key: string, label: string) => void;
      /**
       * Points the window `key` at another address, in place: it keeps its stack slot, open order and anchor,
       * so it stays mounted where it is. When the address already has a window, that one is focused and flashed
       * instead and `key` is left as it was. Returns the key now showing the address, or null when `key` is not
       * open. `handoff` is kept on the entry for a body that mounts fresh at the new address.
       */
      rebind: (key: string, address: ElementAddress, handoff?: ElementWindowHandoff) => string | null;
      /** Registers the window's undo handlers, or clears them with null. */
      registerUndoTarget: (key: string, target: UndoTarget | null) => void;
   };
}

/** Closes `entries` in a state patch: drops their flash and undo registrations and clears a dead `activeKey`. */
function closedPatch(state: ElementWindowState, list: ElementWindowEntry[], entries: ElementWindowEntry[]) {
   const flashNonces = { ...state.flashNonces };
   const undoTargets = { ...state.undoTargets };
   for (const entry of entries) {
      delete flashNonces[entry.key];
      delete undoTargets[entry.key];
   }
   const activeGone = state.activeKey !== null && entries.some((entry) => entry.key === state.activeKey);
   return { windows: list, flashNonces, undoTargets, activeKey: activeGone ? null : state.activeKey };
}

let openCounter = 0;

/**
 * The open element windows - EPHEMERAL, never persisted. It stays free of the tab manager so the tab manager
 * can import it to close an owner's windows without a cycle.
 */
export const useElementWindowStore = create<ElementWindowState>((set, get) => ({
   windows: [],
   activeKey: null,
   flashNonces: {},
   undoTargets: {},
   actions: {
      open: (address, options) => {
         const key = addressKey(address);
         const state = get();
         if (state.windows.some((entry) => entry.key === key)) {
            set({
               windows: moveToFront(state.windows, key),
               activeKey: key,
               flashNonces: { ...state.flashNonces, [key]: (state.flashNonces[key] ?? 0) + 1 },
            });
            return { key, created: false, evicted: null };
         }

         openCounter += 1;
         const entry: ElementWindowEntry = {
            key,
            address,
            label: options.label,
            anchor: options.anchor ?? null,
            openedAt: openCounter,
         };
         const front = state.windows[state.windows.length - 1]?.key ?? null;
         const { list, evicted } = addOrFocus(state.windows, entry, ELEMENT_WINDOW_CAP, state.activeKey ?? front);
         const base = evicted ? closedPatch(state, list, [evicted]) : { ...state, windows: list };
         set({ windows: base.windows, flashNonces: base.flashNonces, undoTargets: base.undoTargets, activeKey: key });
         return { key, created: true, evicted };
      },

      focus: (key) => {
         const state = get();
         if (!state.windows.some((entry) => entry.key === key)) return;
         const windows = moveToFront(state.windows, key);
         if (windows === state.windows && state.activeKey === key) return;
         set({ windows, activeKey: key });
      },

      close: (key) => {
         const state = get();
         const windows = remove(state.windows, key);
         if (windows === state.windows) return;
         const closed = state.windows.filter((entry) => entry.key === key);
         set(closedPatch(state, windows, closed));
      },

      closeWhere: (predicate) => {
         const state = get();
         const { list, removed } = removeWhere(state.windows, predicate);
         if (removed.length === 0) return removed;
         set(closedPatch(state, list, removed));
         return removed;
      },

      closeAll: () => get().actions.closeWhere(() => true),

      setActive: (key) => {
         const state = get();
         if (state.activeKey === key) return;
         if (key !== null && !state.windows.some((entry) => entry.key === key)) return;
         set({ activeKey: key });
      },

      setLabel: (key, label) =>
         set((state) => {
            const target = state.windows.find((entry) => entry.key === key);
            if (!target || target.label === label) return {};
            return { windows: state.windows.map((entry) => (entry === target ? { ...entry, label } : entry)) };
         }),

      rebind: (key, address, handoff) => {
         const state = get();
         const target = state.windows.find((entry) => entry.key === key);
         if (!target) return null;
         const nextKey = addressKey(address);
         if (nextKey === key) return key;
         if (state.windows.some((entry) => entry.key === nextKey)) {
            set({
               windows: moveToFront(state.windows, nextKey),
               activeKey: nextKey,
               flashNonces: { ...state.flashNonces, [nextKey]: (state.flashNonces[nextKey] ?? 0) + 1 },
            });
            return nextKey;
         }
         // The window re-registers its undo handlers under the new key once it re-renders. Its flash nonce
         // moves along, so the next reopen still counts up from the value the mounted window has seen.
         const { windows, flashNonces, undoTargets } = closedPatch(state, state.windows, [target]);
         if (state.flashNonces[key] !== undefined) flashNonces[nextKey] = state.flashNonces[key];
         set({
            windows: windows.map((entry) => (entry === target ? { ...entry, key: nextKey, address, handoff } : entry)),
            flashNonces,
            undoTargets,
            activeKey: state.activeKey === key ? nextKey : state.activeKey,
         });
         return nextKey;
      },

      registerUndoTarget: (key, target) =>
         set((state) => {
            if (target === null) {
               if (!(key in state.undoTargets)) return {};
               const undoTargets = { ...state.undoTargets };
               delete undoTargets[key];
               return { undoTargets };
            }
            if (!state.windows.some((entry) => entry.key === key)) return {};
            return { undoTargets: { ...state.undoTargets, [key]: target } };
         }),
   },
}));

/** Matches a window to its owner (character or board); drawer windows never match. */
export function ownedBy(ownerId: string): (entry: ElementWindowEntry) => boolean {
   return (entry) => ownerIdOf(entry.address) === ownerId;
}
