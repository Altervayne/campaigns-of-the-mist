// -- React Imports --
import { useCallback, useState, useSyncExternalStore } from 'react';

// -- Store Imports --
import { peekInstance } from '@/lib/character/characterStoreRegistry';

// -- Utils Imports --
import { findLiveElement } from '@/lib/elementWindow/liveElement';

// -- Type Imports --
import type { LiveElement, LiveElementAddress } from '@/lib/elementWindow/liveElement';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Character } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/drawer';

export interface LiveElementSource {
   /** The owning character's store, re-read from the registry on every render; undefined once it is gone. */
   instance: CharacterStore | undefined;
   /** The element as the character holds it, or its last content once it was removed. */
   element: LiveElement | null;
   /** The element is no longer in the character (or the character is gone). */
   tombstoned: boolean;
   /** The owner's name, or its last known name once the character is gone. */
   ownerName: string;
   /** The owner's game; undefined once the character is gone. */
   game: GameSystem | undefined;
}

const noop = () => {};

/** Subscribes to one slice of a character store that may be missing; `select` must return stable values. */
function useCharacterSlice<T>(instance: CharacterStore | undefined, select: (character: Character | null) => T): T {
   const subscribe = useCallback((onChange: () => void) => instance?.subscribe(onChange) ?? noop, [instance]);
   return useSyncExternalStore(subscribe, () => select(instance?.getState().character ?? null));
}

/**
 * Binds a live window to its element in the owning character's real store. The store is peeked, never
 * created, so a window never brings a closed character back. Once the element leaves the character the
 * window keeps showing its last content, read-only; it turns live again if the element comes back (an
 * undo on the sheet).
 */
export function useLiveElementSource(address: LiveElementAddress): LiveElementSource {
   const instance = peekInstance(address.characterId);
   const current = useCharacterSlice(instance, (character) => findLiveElement(character, address));
   const ownerName = useCharacterSlice(instance, (character) => character?.name ?? '');
   const game = useCharacterSlice(instance, (character) => character?.game);

   const [lastSeen, setLastSeen] = useState<LiveElement | null>(current);
   if (current && current !== lastSeen) setLastSeen(current);
   const [lastOwnerName, setLastOwnerName] = useState(ownerName);
   if (ownerName && ownerName !== lastOwnerName) setLastOwnerName(ownerName);

   return { instance, element: current ?? lastSeen, tombstoned: current === null, ownerName: ownerName || lastOwnerName, game };
}
