// -- Local Imports --
import { ACTIVE_CHARACTER_ID_KEY } from './characterSession';

// -- Utils Imports --
import { isTabType } from '@/lib/workspaceKind/tabTypes';

// -- Type Imports --
import type { OpenTab } from './tabManagerStore';

/**
 * Workspace session pointer. Replaces the single-id
 * `ACTIVE_CHARACTER_ID_KEY` with the full set of open desktop tabs plus the active
 * one, persisted as a small JSON blob in `localStorage` (the character *data* still
 * lives in IndexedDB). Read synchronously before first paint so boot knows what to
 * restore. This is a localStorage shape bump only, no IndexedDB change.
 *
 * A tab of a type this version does not know was left by a newer one. It stays in the stored list, in its place,
 * and nothing outside this file sees it: a read leaves it out and a write puts it back.
 */

/** localStorage key holding the serialized {@link Workspace}. */
export const WORKSPACE_KEY = 'characters-of-the-mist_workspace';

/** The persisted desktop workspace: the open tabs in order, plus the active tab id. */
export interface Workspace {
   /** Open tabs in tab order. */
   openTabs: OpenTab[];
   /** The active tab id, or `null` when at the menu. */
   activeId: string | null;
}

const EMPTY_WORKSPACE: Workspace = { openTabs: [], activeId: null };

/** The stored tab list as it is, unknown tabs included; `null` when there is none. */
function readStoredTabs(raw: string | null): { tabs: unknown[]; activeId: string | null } | null {
   if (raw === null) return null;
   const parsed = JSON.parse(raw) as Partial<Workspace> | null;
   return parsed && Array.isArray(parsed.openTabs) ? { tabs: parsed.openTabs, activeId: parsed.activeId ?? null } : null;
}

/** The stored entry as a tab, or `null` when its type is unknown. One without a type is a character. */
function toKnownTab(entry: unknown): OpenTab | null {
   if (typeof entry !== 'object' || entry === null) return null;
   const tab = entry as OpenTab;
   if (tab.type === undefined || tab.type === null) return { ...tab, type: 'character' };
   return isTabType(tab.type) ? tab : null;
}

/**
 * Puts the unknown tabs of `stored` back into `openTabs`. Each follows the tab it was stored after, or the
 * nearest earlier one still open, or comes first.
 */
function withUnknownTabs(openTabs: OpenTab[], stored: unknown[]): unknown[] {
   const openIds = new Set(openTabs.map((tab) => tab.id));
   const first: unknown[] = [];
   const after = new Map<string, unknown[]>();
   let followers = first;
   for (const entry of stored) {
      const known = toKnownTab(entry);
      if (!known) {
         followers.push(entry);
      } else if (openIds.has(known.id)) {
         followers = after.get(known.id) ?? [];
         after.set(known.id, followers);
      }
   }
   return [...first, ...openTabs.flatMap((tab) => {
      const kept = after.get(tab.id) ?? [];
      after.delete(tab.id); // a tab stored twice must not repeat them
      return [tab, ...kept];
   })];
}

/**
 * Reads the workspace. When the workspace key is absent but the legacy single-id
 * pointer (`ACTIVE_CHARACTER_ID_KEY`) exists, seeds a one-tab workspace from it,
 * writes that through, and removes the old key (backward-safe migration of the
 * localStorage shape). Returns an empty workspace on a fresh install or any parse
 * failure. `activeId` may name a tab that is not in the list.
 *
 * @returns The current workspace (never throws).
 */
export function readWorkspace(): Workspace {
   try {
      const raw = localStorage.getItem(WORKSPACE_KEY);
      if (raw !== null) {
         const stored = readStoredTabs(raw);
         if (!stored) return EMPTY_WORKSPACE;
         return { openTabs: stored.tabs.map(toKnownTab).filter((tab) => tab !== null), activeId: stored.activeId };
      }

      // Backward seed: convert a lone legacy single-id pointer into a one-tab workspace.
      const legacyActiveId = localStorage.getItem(ACTIVE_CHARACTER_ID_KEY);
      if (legacyActiveId) {
         const seeded: Workspace = {
            openTabs: [{ id: legacyActiveId, type: 'character' }],
            activeId: legacyActiveId,
         };
         writeWorkspace(seeded);
         localStorage.removeItem(ACTIVE_CHARACTER_ID_KEY);
         return seeded;
      }

      return EMPTY_WORKSPACE;
   } catch {
      return EMPTY_WORKSPACE;
   }
}

/** The unknown tabs to keep, read back from the stored list. An unreadable list holds none. */
function readStoredTabsToKeep(): unknown[] {
   try {
      return readStoredTabs(localStorage.getItem(WORKSPACE_KEY))?.tabs ?? [];
   } catch {
      return [];
   }
}

/** Persists the workspace, keeping the stored tabs this version does not know. No-op if localStorage is unavailable. */
export function writeWorkspace({ openTabs, activeId }: Workspace): void {
   try {
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ openTabs: withUnknownTabs(openTabs, readStoredTabsToKeep()), activeId }));
   } catch {
      // localStorage unavailable (e.g. privacy mode): nothing to persist.
   }
}

/** Removes the workspace entirely (used by the reset-app data path). */
export function clearWorkspace(): void {
   try {
      localStorage.removeItem(WORKSPACE_KEY);
   } catch {
      // nothing to clear
   }
}
