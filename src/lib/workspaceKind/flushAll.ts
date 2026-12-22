// -- React Imports --
import { flushSync } from 'react-dom';

// -- Local Imports --
import { listWorkspaceKinds } from './registry';

// -- Repository Imports --
import { getItem } from '@/lib/drawer/drawerRepository';

// -- Utils Imports --
import { listBufferedEdits } from '@/lib/save/bufferedEdits';
import { forgetDrawerItemFailure, settleDrawerItemWrites } from '@/lib/elementWindow/drawerItemSink';

// -- Type Imports --
import type { TabType } from '@/lib/character/tabManagerStore';
import type { WorkspaceKind } from './workspaceKind';

/** Something whose latest edits are not stored. */
export interface UnstoredItem {
   id: string;
   /** `drawerItem` for a drawer row edited in an element window. */
   type: TabType | 'drawerItem';
   /** Empty when it has no name, or none could be read. */
   name: string;
}

/**
 * Commits what the mounted fields hold, in place: no field closes or loses the focus, except a note table cell,
 * whose grid is rebuilt around the new text. Each commit renders before the next one runs, because a field may
 * build its value from what the one before it wrote.
 */
function commitBufferedEdits(): void {
   for (const commit of listBufferedEdits()) {
      try {
         flushSync(commit);
      } catch (error) {
         console.error('Committing a field failed:', error);
      }
   }
}

function readName(kind: WorkspaceKind, id: string): string {
   try {
      return kind.readName({ id, type: kind.type });
   } catch {
      return '';
   }
}

async function flushInstance(kind: WorkspaceKind, id: string): Promise<UnstoredItem[]> {
   let stored = false;
   try {
      stored = await kind.flush(id);
   } catch (error) {
      console.error(`Saving a ${kind.type} failed:`, error);
   }
   return stored ? [] : [{ id, type: kind.type, name: readName(kind, id) }];
}

async function flushKind(kind: WorkspaceKind): Promise<UnstoredItem[]> {
   try {
      return (await Promise.all(kind.instanceIds().map((id) => flushInstance(kind, id)))).flat();
   } catch (error) {
      console.error(`Listing the open ${kind.type} tabs failed:`, error);
      return [{ id: '', type: kind.type, name: '' }];
   }
}

async function flushDrawerWindows(): Promise<UnstoredItem[]> {
   const failedIds = await settleDrawerItemWrites();
   return (await Promise.all(failedIds.map(async (id): Promise<UnstoredItem[]> => {
      try {
         const item = await getItem(id);
         if (item) return [{ id, type: 'drawerItem', name: item.name }];
         forgetDrawerItemFailure(id);
         return [];
      } catch {
         return [{ id, type: 'drawerItem', name: '' }];
      }
   }))).flat();
}

/**
 * Saves everything open: the edits mounted fields still hold, every live instance of every kind, and the drawer
 * rows edited in element windows. Resolves to what could not be stored, empty when all of it is. One failure
 * never stops the rest. Call it outside a React render or effect.
 */
export async function flushAll(): Promise<UnstoredItem[]> {
   commitBufferedEdits();
   return (await Promise.all([...listWorkspaceKinds().map(flushKind), flushDrawerWindows()])).flat();
}
