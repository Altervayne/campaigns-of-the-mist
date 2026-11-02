/*
 * The post-commit change signal for drawer items: one emit per committed write to the `items` store,
 * whichever module wrote it. The database side feeds it from table hooks (`drawerItemChangeHooks.ts`);
 * this module stays database-free so any consumer can subscribe without pulling in Dexie.
 */

/** One committed change: the touched item ids, or `all` when the whole store changed (a reset). */
export interface DrawerItemChange {
   ids: ReadonlySet<string>;
   all: boolean;
}

export type DrawerItemChangeListener = (change: DrawerItemChange) => void;

const listeners = new Set<DrawerItemChangeListener>();

/** Subscribes to committed drawer item changes; returns an unsubscribe function. */
export function subscribeDrawerItemChanges(listener: DrawerItemChangeListener): () => void {
   listeners.add(listener);
   return () => {
      listeners.delete(listener);
   };
}

/** Notifies every listener. A throwing listener is reported and never stops the others. */
export function emitDrawerItemChanges(change: DrawerItemChange): void {
   for (const listener of [...listeners]) {
      try {
         listener(change);
      } catch (error) {
         console.error('Drawer item change listener failed', error);
      }
   }
}

/** Whether `change` covers item `itemId`. */
export function drawerItemChangeTouches(change: DrawerItemChange, itemId: string): boolean {
   return change.all || change.ids.has(itemId);
}
