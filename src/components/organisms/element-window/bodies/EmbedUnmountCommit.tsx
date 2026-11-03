// -- React Imports --
import { useEffect, useRef } from 'react';

// -- Utils Imports --
import { readEmbedItem } from '@/lib/board/useEmbedCharacterStore';

// -- Type Imports --
import type { EmbedSlot } from '@/lib/board/useEmbedCharacterStore';
import type { CharacterStore } from '@/lib/stores/characterStore';

interface EmbedUnmountCommitProps {
   store: CharacterStore;
   slot: EmbedSlot;
   onCommit: (next: unknown) => void;
}

/**
 * Commits an embed store's item when the window unmounts, synchronously. Fields flush their buffered text into
 * the store as they unmount, after the embed sync has already stopped listening, and the sync's own trailing
 * flush runs a microtask later. Rendered after the element, its cleanup runs once every field has flushed, so
 * the owner holds the last edit by the time the unmount returns. A repeat of the same value is the writer's
 * no-op.
 */
export function EmbedUnmountCommit({ store, slot, onCommit }: EmbedUnmountCommitProps) {
   const onCommitRef = useRef(onCommit);
   useEffect(() => { onCommitRef.current = onCommit; });

   useEffect(() => () => {
      const item = readEmbedItem(slot, store.getState().character);
      if (item !== undefined) onCommitRef.current(item);
   }, [store, slot]);

   return null;
}
