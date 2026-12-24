// -- Store Registry Imports --
import { peekInstance } from '@/lib/character/characterStoreRegistry';
import { peekBoardInstance } from '@/lib/board/boardStoreRegistry';
import { peekNoteInstance } from '@/lib/notes/noteStoreRegistry';

// -- Repository Imports --
import { getCharacter } from '@/lib/character/characterRepository';
import { loadBoard } from '@/lib/board/boardRepository';
import { getNote } from '@/lib/notes/noteRepository';
import { recordToNote } from '@/lib/notes/noteRecords';

// -- Local Imports --
import { isDemoId } from '@/lib/tutorial/demo/demoSentinels';
import { checkUnsavedWork } from './checkUnsavedWork';
import { deriveUnsavedFlag, drawerItemExists } from './deriveUnsavedFlag';

// -- Type Imports --
import type { FeatureTabType } from '@/features/feature';
import type { TabType } from '@/lib/workspaceKind/tabTypes';

/** A tab of a kind every build has. A feature's kind makes its own check. */
interface SharedTab {
   id: string;
   type: Exclude<TabType, FeatureTabType>;
}

/** What the close check reads off a tab's live store, whatever its kind. */
interface LiveTabState {
   drawerItemId: string | null;
   hasUnsavedChanges: boolean;
   setHasUnsavedChanges: (value: boolean) => void;
}

/** The tab's live state, or `null` while its document is not loaded. */
function readLiveState({ id, type }: SharedTab): LiveTabState | null {
   if (type === 'board') {
      const state = peekBoardInstance(id)?.getState();
      if (!state?.boardId) return null;
      return { drawerItemId: state.drawerItemId, hasUnsavedChanges: state.hasUnsavedChanges, setHasUnsavedChanges: state.actions.setHasUnsavedChanges };
   }
   if (type === 'note') {
      const state = peekNoteInstance(id)?.getState();
      if (!state?.note) return null;
      return { drawerItemId: state.drawerItemId, hasUnsavedChanges: state.hasUnsavedChanges, setHasUnsavedChanges: state.actions.setHasUnsavedChanges };
   }
   const state = peekInstance(id)?.getState();
   if (!state?.character) return null;
   return { drawerItemId: state.character.drawerItemId ?? null, hasUnsavedChanges: state.hasUnsavedChanges, setHasUnsavedChanges: state.actions.setHasUnsavedChanges };
}

/** Derives the flag of a tab that is not loaded from its stored row. A missing row holds nothing to lose. */
async function readStoredFlag({ id, type }: SharedTab): Promise<boolean> {
   if (type === 'board') {
      const board = await loadBoard(id);
      return board ? deriveUnsavedFlag({ kind: 'board', data: board }, board.drawerItemId) : false;
   }
   if (type === 'note') {
      const record = await getNote(id);
      return record ? deriveUnsavedFlag({ kind: 'note', data: recordToNote(record) }, record.drawerItemId) : false;
   }
   const record = await getCharacter(id);
   return record ? deriveUnsavedFlag({ kind: 'character', data: record.character }, record.drawerItemId) : false;
}

/**
 * Whether closing `tab` would lose work: the check behind its close. A loaded tab answers from its live flag,
 * which is raised here when the drawer item it links to is gone.
 */
export function hasUnsavedWork(tab: SharedTab): Promise<boolean> {
   return checkUnsavedWork(() => checkTab(tab));
}

/** Checks a loaded tab against its live flag and drawer link, and any other against its stored row. */
async function checkTab(tab: SharedTab): Promise<boolean> {
   const live = readLiveState(tab);
   if (!live) return readStoredFlag(tab);
   if (live.hasUnsavedChanges) return true;
   if (live.drawerItemId && !isDemoId(tab.id) && !(await drawerItemExists(live.drawerItemId))) {
      live.setHasUnsavedChanges(true);
      return true;
   }
   // An edit can land while the drawer is read.
   return readLiveState(tab)?.hasUnsavedChanges ?? false;
}
