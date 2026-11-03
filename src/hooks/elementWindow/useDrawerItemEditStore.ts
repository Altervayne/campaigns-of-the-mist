// -- React Imports --
import { useCallback, useEffect, useRef, useState } from 'react';

// -- Store Imports --
import { createCharacterStore } from '@/lib/stores/characterStore';

// -- Utils Imports --
import { createEmbedSync, readEmbedItem, seedCharacter } from '@/lib/board/useEmbedCharacterStore';
import { overlayWindowDisplayState } from '@/lib/elementWindow/windowDisplayState';

// -- Type Imports --
import type { EmbedSlot, EmbedSync } from '@/lib/board/useEmbedCharacterStore';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';

interface UseDrawerItemEditStoreArgs {
   type: GeneralItemType;
   slot: EmbedSlot;
   /** The stored row's content; a change reseeds the store (an undo, or an edit made elsewhere). */
   stored: DrawerItemContent;
   /** The value the store starts from: the stored content under the window's display state. */
   initial: DrawerItemContent;
   /** Receives every edited item; the caller queues it on the window's sink. */
   onCommit: (next: unknown) => void;
}

export interface DrawerItemEditStore {
   store: CharacterStore;
   /** Commits the store's item now if it diverged from the last value synced. */
   flush: () => void;
}

/*
 * The private character store an unlocked drawer window edits, wired through the same embed sync a board copy
 * uses. Two differences from the board host: a reseed keeps the window's own display state (read off the
 * store), so the stored row's flip or view mode never overrides what the window shows; and the store lives for
 * one edit session, so locking or closing unmounts it and the trailing flush commits the last buffered edit.
 * The drawer owns undo, so the store's own history is paused.
 */
export function useDrawerItemEditStore({ type, slot, stored, initial, onCommit }: UseDrawerItemEditStoreArgs): DrawerItemEditStore {
   const onCommitRef = useRef(onCommit);
   useEffect(() => { onCommitRef.current = onCommit; });

   const [store] = useState<CharacterStore>(() => {
      const created = createCharacterStore();
      created.temporal.getState().pause();
      created.setState({ character: seedCharacter(slot, initial) });
      return created;
   });
   const [initialData] = useState(initial);

   const syncRef = useRef<EmbedSync | null>(null);
   useEffect(() => {
      const sync = createEmbedSync(store, slot, initialData, (next) => onCommitRef.current(next));
      syncRef.current = sync;
      return () => {
         syncRef.current = null;
         sync.dispose();
         // Fields flush on unmount after this cleanup (a removed subtree unmounts parent-first); the
         // microtask trails them, and the guard no-ops when nothing changed.
         queueMicrotask(() => sync.flush());
      };
   }, [store, slot, initialData]);

   useEffect(() => {
      const current = readEmbedItem(slot, store.getState().character);
      syncRef.current?.reseed(overlayWindowDisplayState(type, stored, current));
   }, [store, slot, type, stored]);

   const flush = useCallback(() => syncRef.current?.flush(), []);
   return { store, flush };
}
