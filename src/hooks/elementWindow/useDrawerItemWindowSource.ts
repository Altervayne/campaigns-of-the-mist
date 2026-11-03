// -- React Imports --
import { useEffect, useState } from 'react';

// -- Drawer Imports --
import { getItem } from '@/lib/drawer/drawerRepository';
import { drawerItemChangeTouches, subscribeDrawerItemChanges } from '@/lib/drawer/drawerItemChangeBus';

// -- Utils Imports --
import { serializeDrawerContent } from '@/lib/elementWindow/drawerItemSink';

// -- Type Imports --
import type { DrawerItemRecord } from '@/lib/drawer/drawerRecords';
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';

export type DrawerItemWindowStatus = 'loading' | 'live' | 'tombstoned';

export interface DrawerItemWindowSource {
   status: DrawerItemWindowStatus;
   /** The row as last read. A tombstone keeps it, so the window can still show the last content. */
   item: DrawerItemRecord | null;
   /** Bumped each time a read brings content this window did not write: an edit made elsewhere, or an undo. */
   externalChange: number;
}

interface BoundSource extends DrawerItemWindowSource {
   itemId: string;
}

type WindowSink = Pick<DrawerItemSink, 'idle' | 'version' | 'lastWritten'>;

/*
 * The drawer row behind an element window, kept current through the drawer item change bus. A read waits
 * for the window's own queued writes to settle and is discarded when a new write was queued meanwhile, so the
 * window is never reseeded with a value older than what it already holds. A missing row is a tombstone, and
 * a tombstone is final for that row: the window stops reading, even if a later undo brings the row back. A
 * new `itemId` (the window re-addressed to another row) starts over from loading, keeping the last row on
 * screen until the new one is read.
 */
export function useDrawerItemWindowSource(itemId: string, sink: WindowSink): DrawerItemWindowSource {
   const [source, setSource] = useState<BoundSource>({ itemId, status: 'loading', item: null, externalChange: 0 });
   let current = source;
   if (source.itemId !== itemId) {
      current = { ...source, itemId, status: 'loading' };
      setSource(current);
   }

   useEffect(() => {
      let cancelled = false;
      let tombstoned = false;
      let latestRead = 0;
      // The last row applied by this subscription; null until the first read lands.
      let lastApplied: DrawerItemRecord | null = null;

      const isExternal = (row: DrawerItemRecord): boolean => {
         if (!lastApplied) return false;
         const next = serializeDrawerContent(row.content);
         return next !== serializeDrawerContent(lastApplied.content) && next !== sink.lastWritten();
      };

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
               setSource((prev) => ({ ...prev, itemId, status: 'tombstoned' }));
               return;
            }
            const external = isExternal(row);
            lastApplied = row;
            setSource((prev) => ({
               itemId,
               status: 'live',
               item: row,
               externalChange: external ? prev.externalChange + 1 : prev.externalChange,
            }));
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

   return { status: current.status, item: current.item, externalChange: current.externalChange };
}
