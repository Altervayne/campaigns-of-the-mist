// -- Library Imports --
import Dexie from 'dexie';

/*
 * Keeps old code off a database that a newer version of the app has upgraded, or is about to upgrade.
 *
 * Two moments matter. While the database is open, a newer tab asking to upgrade it fires `versionchange`:
 * pending saves are given a moment to land, then the connection closes for good. When the database opens,
 * an installed version above the declared one closes it before Dexie reads or repairs anything.
 *
 * Dexie's own handling reopens the newer database on the next access and keeps writing, so auto-open is
 * disabled on close. Deleting the database and Dexie's same-version schema repair are left to Dexie.
 */

/** Why the database is closed: an open tab was overtaken, or the installed database was already newer. */
export type NewerVersionReason = 'upgraded-elsewhere' | 'newer-installed';

/** Outlasts every store's autosave debounce, so an edit made just before the close still saves. */
const AUTOSAVE_WAIT_MS = 600;

/** The longest a newer tab's upgrade is kept waiting. */
const CLOSE_DEADLINE_MS = 3000;

/** Passes through the write queue before closing; a save that spans several transactions needs several. */
const DRAIN_PASSES = 25;

/** Dexie multiplies its versions by ten for IndexedDB, and uses the last digit for schema repairs. */
const NATIVE_VERSION_FACTOR = 10;

// ==================
//  Status
// ==================

let newerVersionReason: NewerVersionReason | null = null;
const listeners = new Set<() => void>();

/** The reason the database was closed, or `null` while this version may use it. */
export function getNewerVersionReason(): NewerVersionReason | null {
   return newerVersionReason;
}

/** Subscribes to the reason being set. Returns the unsubscribe. */
export function subscribeToNewerVersion(listener: () => void): () => void {
   listeners.add(listener);
   return () => { listeners.delete(listener); };
}

function announce(reason: NewerVersionReason): void {
   newerVersionReason = reason;
   for (const listener of [...listeners]) listener();
}

// ==================
//  Guard
// ==================

const wait = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Waits for the armed autosaves to fire, then for the writes they queued to commit. */
async function drainPendingSaves(db: Dexie): Promise<void> {
   await wait(AUTOSAVE_WAIT_MS);
   // A read over every table queues behind the writes already in line.
   for (let pass = 0; pass < DRAIN_PASSES; pass += 1) {
      await db.transaction('r', db.tables, () => db.tables[0].count());
   }
}

/** The parts of the IndexedDB factory Dexie uses. `databases` is missing in older browsers. */
type GuardedFactory = Pick<IDBFactory, 'open' | 'deleteDatabase'> & Partial<Pick<IDBFactory, 'databases'>>;

/**
 * Guards one Dexie database. Pass {@link DatabaseVersionGuard.indexedDB} to the Dexie constructor, then
 * call {@link DatabaseVersionGuard.attach} once its versions are declared.
 */
export class DatabaseVersionGuard {
   private db: Dexie | null = null;
   private isRetired = false;

   /** The IndexedDB factory Dexie opens through. `undefined` where IndexedDB is missing, which Dexie reports itself. */
   readonly indexedDB: GuardedFactory | undefined = this.createFactory(Dexie.dependencies.indexedDB as IDBFactory | undefined);

   attach(db: Dexie): void {
      this.db = db;
      // Returning false stops Dexie's own subscriber, which closes at once and allows a reopen.
      db.on('versionchange', (event) => {
         if (this.isRetired) return false;
         if (!this.isNewer(event.newVersion)) return;
         void this.retireOpenConnection(db);
         return false;
      });
   }

   /** `null` is a deletion. */
   private isNewer(nativeVersion: number | null): boolean {
      if (!this.db || nativeVersion === null) return false;
      return Math.floor(nativeVersion / NATIVE_VERSION_FACTOR) > this.db.verno;
   }

   private async retireOpenConnection(db: Dexie): Promise<void> {
      this.isRetired = true;
      announce('upgraded-elsewhere');
      try {
         await Promise.race([drainPendingSaves(db), wait(CLOSE_DEADLINE_MS)]);
      } catch (error) {
         console.error('Pending saves could not be confirmed before closing the database:', error);
      } finally {
         db.close({ disableAutoOpen: true });
      }
   }

   private createFactory(native: IDBFactory | undefined): GuardedFactory | undefined {
      if (!native) return undefined;
      return {
         open: (name, version) => {
            const request = version === undefined ? native.open(name) : native.open(name, version);
            // Registered before Dexie's own handler, so a newer database never reaches it: on open, Dexie
            // adds the indexes it finds missing, which would alter the newer schema.
            request.addEventListener('success', (event) => {
               if (!this.isRetired && !this.isNewer(request.result.version)) return;
               event.stopImmediatePropagation();
               request.result.close();
               this.db?.close({ disableAutoOpen: true });
               if (this.isRetired) return;
               this.isRetired = true;
               announce('newer-installed');
            });
            return request;
         },
         deleteDatabase: (name) => native.deleteDatabase(name),
         ...(typeof native.databases === 'function' && { databases: () => native.databases() }),
      };
   }
}
