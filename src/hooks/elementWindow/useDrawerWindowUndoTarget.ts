// -- React Imports --
import { useEffect, useRef } from 'react';

// -- Store Imports --
import { useDrawerStore } from '@/lib/stores/drawerStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { getActiveDrawerEngine } from '@/lib/drawer/drawerCommandEngine';

// -- Type Imports --
import type { DrawerItemSink } from '@/lib/elementWindow/drawerItemSink';

/** Commits the window's pending edit, waits for its writes, then runs `step` on the drawer history. */
async function afterPendingWrites(flush: () => void, sink: DrawerItemSink, step: () => Promise<void>): Promise<void> {
   flush();
   await sink.idle();
   await step();
}

/**
 * Registers an unlocked drawer window as the undo target while it is mounted and `enabled`. Undo and redo walk
 * the one global drawer history, after the window's own pending edit has been committed, so the first undo
 * reverts it.
 */
export function useDrawerWindowUndoTarget(windowKey: string, sink: DrawerItemSink, flush: () => void, enabled = true): void {
   const flushRef = useRef(flush);
   useEffect(() => { flushRef.current = flush; });

   useEffect(() => {
      if (!enabled) return;
      const { registerUndoTarget } = useElementWindowStore.getState().actions;
      const run = (step: () => Promise<void>) => {
         afterPendingWrites(() => flushRef.current(), sink, step)
            .catch((error: unknown) => console.error('Element window undo failed', error));
      };
      registerUndoTarget(windowKey, {
         canUndo: () => sink.pending() || getActiveDrawerEngine().canUndo(),
         canRedo: () => getActiveDrawerEngine().canRedo(),
         undo: () => run(async () => {
            if (getActiveDrawerEngine().canUndo()) await useDrawerStore.getState().actions.undoDrawer();
         }),
         redo: () => run(async () => {
            if (getActiveDrawerEngine().canRedo()) await useDrawerStore.getState().actions.redoDrawer();
         }),
      });
      return () => registerUndoTarget(windowKey, null);
   }, [windowKey, sink, enabled]);
}
