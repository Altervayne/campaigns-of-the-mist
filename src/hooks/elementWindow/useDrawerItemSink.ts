// -- React Imports --
import { useState } from 'react';

// -- Store Imports --
import { useDrawerStore } from '@/lib/stores/drawerStore';

// -- Utils Imports --
import { getItem } from '@/lib/drawer/drawerRepository';
import { createDrawerItemSink } from '@/lib/elementWindow/drawerItemSink';

// -- Type Imports --
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';

function createWindowSink(itemId: string): DrawerItemSink {
   return createDrawerItemSink({
      itemId,
      readStored: getItem,
      execute: (id, content) => useDrawerStore.getState().actions.updateItem(id, content),
   });
}

/**
 * The window's one writer for the drawer row it shows. A window re-addressed to another row gets a fresh
 * sink; the old one keeps draining its queue, so an edit flushed on the way out still lands on its own row.
 */
export function useDrawerItemSink(itemId: string): DrawerItemSink {
   const [bound, setBound] = useState(() => ({ itemId, sink: createWindowSink(itemId) }));
   if (bound.itemId === itemId) return bound.sink;
   const next = { itemId, sink: createWindowSink(itemId) };
   setBound(next);
   return next.sink;
}
