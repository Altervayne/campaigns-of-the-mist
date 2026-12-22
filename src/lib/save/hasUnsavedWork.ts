// -- Store Registry Imports --
import { peekInstance } from '@/lib/character/characterStoreRegistry';
import { peekBoardInstance } from '@/lib/board/boardStoreRegistry';
import { peekNoteInstance } from '@/lib/notes/noteStoreRegistry';
import { peekPdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Repository Imports --
import { getCharacter } from '@/lib/character/characterRepository';
import { loadBoard } from '@/lib/board/boardRepository';
import { getNote } from '@/lib/notes/noteRepository';
import { recordToNote } from '@/lib/notes/noteRecords';
import { getPdf } from '@/lib/pdf/pdfRepository';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { shouldWarnOnTransientMapClose } from '@/lib/maps/mapDrawerItem';

// -- Local Imports --
import { hasAnnotations } from '@/lib/pdf/annotations';
import { isDemoId } from '@/lib/tutorial/demo/demoSentinels';
import { deriveUnsavedFlag, drawerItemExists } from './deriveUnsavedFlag';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';

/** What the close check reads off a tab's live store, whatever its kind. */
interface LiveTabState {
   drawerItemId: string | null;
   hasUnsavedChanges: boolean;
   setHasUnsavedChanges: (value: boolean) => void;
}

/** The tab's live state, or `null` while its document is not loaded. */
function readLiveState({ id, type }: Pick<OpenTab, 'id' | 'type'>): LiveTabState | null {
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
async function readStoredFlag({ id, type }: Pick<OpenTab, 'id' | 'type'>): Promise<boolean> {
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
 * Whether closing `tab` would lose work: the check behind every close. A loaded tab answers from its live flag,
 * which is raised here when the drawer item it links to is gone. A pdf saves its annotations as they are made,
 * so it asks only when that fails or no drawer item holds them. A failed read counts as unsaved, so the close asks instead of deleting.
 */
export async function hasUnsavedWork(tab: Pick<OpenTab, 'id' | 'type'>): Promise<boolean> {
   try {
      if (tab.type === 'pdf') return await checkPdf(tab.id);
      return tab.type === 'map' ? await checkMap(tab.id) : await checkTab(tab);
   } catch (error) {
      console.error('Checking a tab for unsaved work failed:', error);
      return true;
   }
}

/**
 * A map saves every edit as it is made, so a map in the drawer has nothing to lose. One that is not, asks when
 * it has content or an image is still being imported; only the active map can be importing.
 */
async function checkMap(id: string): Promise<boolean> {
   if ((await getMapItemIdMap()).has(id)) return false;
   const { activeMapId, importing } = useMapStore.getState();
   return shouldWarnOnTransientMapClose(id, activeMapId === id && importing);
}

/**
 * Saves a loaded pdf again: closing drops its instance, so annotations that cannot be stored would go with it.
 * The row then holds the latest ones, loaded or not. It goes too, so they are lost without a drawer item.
 */
async function checkPdf(id: string): Promise<boolean> {
   const stored = await peekPdfInstance(id)?.getState().actions.flush();
   if (stored === false) return true;
   const record = await getPdf(id);
   if (!hasAnnotations(record)) return false;
   return !record?.drawerItemId || !(await drawerItemExists(record.drawerItemId));
}

/** Checks a loaded tab against its live flag and drawer link, and any other against its stored row. */
async function checkTab(tab: Pick<OpenTab, 'id' | 'type'>): Promise<boolean> {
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
