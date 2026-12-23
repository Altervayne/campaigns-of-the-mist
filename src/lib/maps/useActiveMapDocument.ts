// -- React Imports --
import { useEffect, useState } from 'react';

// -- Store Imports --
import { useActiveMapId } from '@/lib/stores/mapStore';

// -- Drawer Data Layer Imports --
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';

// -- Type Imports --
import type { ActiveDocument } from '@/features/ui/featureUi';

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

/** The map of the active tab, or `null` off a map. Its drawer item only references it, so the id takes a lookup. */
export function useActiveMapDocument(): ActiveDocument | null {
   const mapRootId = useActiveMapId();
   const drawerItemId = useMapDrawerId(mapRootId);
   return mapRootId === null ? null : { drawerItemId };
}
