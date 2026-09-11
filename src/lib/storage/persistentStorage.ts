/*
 * Requests persistent-box storage for the origin. Offline-first means every note, board,
 * asset, PDF, and map lives only in this browser's IndexedDB; by default that data is
 * best-effort and the browser may evict it under disk pressure with no warning and no
 * recovery. Persistence moves the origin to the persistent box, evicted only by explicit
 * user action. Chromium grants it silently for engaged/installed PWAs; Firefox may prompt;
 * some contexts deny. Every call here is best-effort and never throws, so startup and the
 * Settings readout stay unaffected whatever the environment answers.
 */

/**
 * Ensures persistent storage, returning the resulting grant state. `null` when the API is
 * unavailable (or the call throws). Checks `persisted()` first so an already-persistent
 * origin never re-requests.
 */
export async function ensurePersistentStorage(): Promise<boolean | null> {
   if (!navigator.storage?.persist) return null;
   try {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
   } catch {
      return null;
   }
}

/**
 * Reads the current persistence grant without requesting it, for the Settings readout.
 * `null` when the API is unavailable or the call throws.
 */
export async function isStoragePersisted(): Promise<boolean | null> {
   if (!navigator.storage?.persisted) return null;
   try {
      return await navigator.storage.persisted();
   } catch {
      return null;
   }
}
