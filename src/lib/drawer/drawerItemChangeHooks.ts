// -- Local Imports --
import { emitDrawerItemChanges } from './drawerItemChangeBus';

// -- Type Imports --
import type { Transaction } from 'dexie';
import type { DrawerDatabase } from './drawerDatabase';

/*
 * Feeds the drawer item change bus from Dexie's `creating` / `updating` / `deleting` hooks on `items`, so
 * every writer is covered without call-site discipline. The hooks run inside the user's write: they only
 * record the id against the root transaction and never throw or await. One emit follows the root
 * transaction's `complete`; an aborted or failed transaction never completes, so it emits nothing.
 *
 * A nested `db.transaction` gets its own Dexie transaction whose `complete` fires when its scope ends, before
 * the shared IndexedDB transaction commits, so ids are always collected on the outermost one.
 *
 * Dexie runs `Table.clear()` through the `deleting` hook too once one is registered, so a clear reports
 * every removed id.
 */

interface PendingDrawerItemChange {
   ids: Set<string>;
   all: boolean;
}

const installedDatabases = new WeakSet<DrawerDatabase>();
const pendingByTransaction = new WeakMap<Transaction, PendingDrawerItemChange>();

function rootTransactionOf(transaction: Transaction): Transaction {
   let root = transaction;
   while (root.parent) root = root.parent;
   return root;
}

function flushPending(pending: PendingDrawerItemChange): void {
   try {
      emitDrawerItemChanges({ ids: pending.ids, all: pending.all });
   } catch (error) {
      console.error('Drawer item change emit failed', error);
   }
}

function recordChange(key: unknown, transaction: Transaction | undefined): void {
   // A throw here would abort the user's write, so any failure only costs the signal.
   try {
      if (!transaction) return;
      const root = rootTransactionOf(transaction);
      let pending = pendingByTransaction.get(root);
      if (!pending) {
         const created: PendingDrawerItemChange = { ids: new Set(), all: false };
         pendingByTransaction.set(root, created);
         root.on('complete', () => flushPending(created));
         pending = created;
      }
      // Item ids are app-assigned strings; anything else cannot be named, so the change widens to the whole store.
      if (typeof key === 'string') pending.ids.add(key);
      else pending.all = true;
   } catch (error) {
      console.error('Drawer item change capture failed', error);
   }
}

/**
 * Registers the change hooks on `database.items`. Idempotent per instance, so a second call never doubles
 * the emits.
 */
export function installDrawerItemChangeHooks(database: DrawerDatabase): void {
   if (installedDatabases.has(database)) return;
   installedDatabases.add(database);

   // Each hook returns nothing: a return value from `creating` would become the primary key, and one from
   // `updating` would be merged into the write.
   database.items.hook('creating', (primKey, _obj, transaction) => {
      recordChange(primKey, transaction);
   });
   database.items.hook('updating', (_modifications, primKey, _obj, transaction) => {
      recordChange(primKey, transaction);
   });
   database.items.hook('deleting', (primKey, _obj, transaction) => {
      recordChange(primKey, transaction);
   });
}
