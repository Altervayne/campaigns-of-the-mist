// -- React Imports --
import { useEffect, useState, useSyncExternalStore } from 'react';

// -- Store Imports --
import { useCharacterStore } from '@/lib/stores/characterStore';

// -- Drawer Data Layer Imports --
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';

/*
 * The saved drawer item id of the ACTIVE workspace (note / pdf / board / map / character), or null when it is
 * unsaved or nothing is open. Lets ONE sidebar Find-in-Drawer affordance serve every workspace kind instead
 * of a per-chrome button. Character is the app-global store; note / pdf / board are per-instance, so their
 * currently-active stores are passed in from the workspace contexts. Maps use a singleton store keyed by the
 * active ROOT map id: the MAP item is a reference, so its item id comes from a targeted repository lookup, not
 * an in-memory field. Exactly one workspace is active at a time, so the kind is read from presence in
 * resolveActiveWindow's pdf > note > board > map > character priority - no separate active-window input, so
 * this stays callable before the page's early returns. Reads are reactive, so the affordance appears the
 * moment a workspace is first saved.
 */

/** The minimal shape read here: every workspace instance store carries `drawerItemId` at the top of its state. */
interface DrawerIdStore {
   getState(): { drawerItemId: string | null };
   subscribe(listener: () => void): () => void;
}

const EMPTY_SUBSCRIBE = () => () => {};

/** Reactively reads `drawerItemId` off a possibly-null instance store; null-safe so the hook stays unconditional. */
function useInstanceDrawerId(store: DrawerIdStore | null): string | null {
   return useSyncExternalStore(
      store ? store.subscribe : EMPTY_SUBSCRIBE,
      store ? () => store.getState().drawerItemId : () => null,
   );
}

/** Resolves a root map id to its `MAP` drawer item id via a targeted repository lookup; null while unresolved or absent. */
function useMapDrawerId(mapRootId: string | null): string | null {
   const [resolved, setResolved] = useState<{ rootId: string; itemId: string | null } | null>(null);
   useEffect(() => {
      if (!mapRootId) return;
      let cancelled = false;
      void getMapItemIdMap().then((map) => {
         if (!cancelled) setResolved({ rootId: mapRootId, itemId: map.get(mapRootId) ?? null });
      });
      return () => { cancelled = true; };
   }, [mapRootId]);
   // Trust a resolution only for the current map; a just-switched map reads null until its lookup lands.
   return resolved?.rootId === mapRootId ? resolved.itemId : null;
}

interface ActiveWorkspaceStores {
   note: DrawerIdStore | null;
   pdf: DrawerIdStore | null;
   board: DrawerIdStore | null;
   /** The active ROOT map id (singleton store), or null off a map; resolved to its item id by repository lookup. */
   map: string | null;
}

export function useActiveWorkspaceDrawerItemId({ note, pdf, board, map }: ActiveWorkspaceStores): string | null {
   const characterDrawerId = useCharacterStore((state) => state.character?.drawerItemId ?? null);
   const hasCharacter = useCharacterStore((state) => state.character != null);
   const noteDrawerId = useInstanceDrawerId(note);
   const pdfDrawerId = useInstanceDrawerId(pdf);
   const boardDrawerId = useInstanceDrawerId(board);
   const mapDrawerId = useMapDrawerId(map);

   // The active kind is whichever instance store is mounted (pdf > note > board > map), else a loaded character.
   if (pdf) return pdfDrawerId;
   if (note) return noteDrawerId;
   if (board) return boardDrawerId;
   if (map) return mapDrawerId;
   if (hasCharacter) return characterDrawerId;
   return null;
}
