// -- React Imports --
import { useEffect, useState } from 'react';

// -- Drawer Imports --
import { getItem } from '@/lib/drawer/drawerRepository';
import { drawerItemChangeTouches, subscribeDrawerItemChanges } from '@/lib/drawer/drawerItemChangeBus';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';

export type DrawerItemWindowStatus = 'loading' | 'live' | 'tombstoned';

export interface DrawerItemWindowSource {
   status: DrawerItemWindowStatus;
   /** The row as last read. A tombstone keeps it, so the window can still show the last content. */
   item: DrawerItemRecord | null;
}

/*
 * The drawer row behind an element window, kept current through the drawer item change bus. A read waits
 * for the window's own queued writes to settle and is discarded when a new write was queued meanwhile, so the
 * window is never reseeded with a value older than what it already holds. A missing row is a tombstone, and
 * a tombstone is final: the window stops reading, even if a later undo brings the row back.
 */
export function useDrawerItemWindowSource(itemId: string, sink: Pick<DrawerItemSink, 'idle' | 'version'>): DrawerItemWindowSource {
   const [source, setSource] = useState<DrawerItemWindowSource>({ status: 'loading', item: null });

   useEffect(() => {
      let cancelled = false;
      let tombstoned = false;
      let latestRead = 0;

      const read = async (): Promise<void> => {
         const readId = ++latestRead;
         for (;;) {
            await sink.idle();
            const versionBefore = sink.version();
            const row = await getItem(itemId);
            if (cancelled || tombstoned || readId !== latestRead) return;
            if (sink.version() !== versionBefore) continue;
            if (!row) {
               tombstoned = true;
               setSource((current) => ({ status: 'tombstoned', item: current.item }));
               return;
            }
            setSource({ status: 'live', item: row });
            return;
         }
      };

      const reread = () => {
         read().catch((error: unknown) => console.error('Element window read failed', error));
      };
      reread();
      const unsubscribe = subscribeDrawerItemChanges((change) => {
         if (drawerItemChangeTouches(change, itemId)) reread();
      });
      return () => {
         cancelled = true;
         unsubscribe();
      };
   }, [itemId, sink]);

   return source;
}
