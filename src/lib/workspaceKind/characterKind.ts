// -- Store Registry Imports --
import {
   SINGLE_ACTIVE_INSTANCE_ID,
   disposeInstance,
   getActiveCharacterStore,
   getCharacterInstanceIds,
   getMenuFallbackInstance,
   getOrCreateInstance,
   peekInstance,
   setActiveInstance,
} from '@/lib/character/characterStoreRegistry';
import { attachPersistenceHandle, detachPersistenceHandle, discardPersistenceHandle, flushPersistenceHandle } from '@/lib/character/characterPersistence';

// -- Repository Imports --
import { deleteCharacter, getCharacter } from '@/lib/character/characterRepository';
import { getCharacterItemIdMap, getItem } from '@/lib/drawer/drawerRepository';
import { deriveUnsavedFlag } from '@/lib/save/deriveUnsavedFlag';
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';

// -- Utils Imports --
import { characterUndoTarget } from '@/lib/elementWindow/characterUndoTarget';
import { harmonizeData } from '@/lib/harmonization';
import { ACCEPT_ENTITY_IMPORT } from '@/lib/utils/fileAccept';

// -- Type Imports --
import type { Character } from '@/lib/types/character';
import type { WorkspaceKind } from './workspaceKind';

/**
 * Brings up the instance of a character held in memory: a new one, an import, or a drawer copy. The load is
 * unguarded, so the handle autosaves it as a working row. One opened from the drawer matches its saved copy and
 * starts clean; one with no link starts unsaved.
 */
export function startCharacterInstance(character: Character, drawerItemId?: string): void {
   const instance = getOrCreateInstance(character.id);
   attachPersistenceHandle(character.id, instance);
   instance.getState().actions.loadCharacter(character, drawerItemId);
   if (drawerItemId) instance.getState().actions.setHasUnsavedChanges(false);
}

/** Loads under the handle's guard, so the restored state is not written straight back. */
async function hydrate(id: string): Promise<boolean> {
   const record = await getCharacter(id);
   if (!record) return false;

   const harmonized = harmonizeData(record.character, 'FULL_CHARACTER_SHEET');
   const hasUnsavedChanges = await deriveUnsavedFlag({ kind: 'character', data: harmonized }, record.drawerItemId);
   const instance = getOrCreateInstance(id);
   const handle = attachPersistenceHandle(id, instance);
   handle.hydrate(harmonized, record.drawerItemId ?? undefined);
   // `loadCharacter` reads the link alone; the stored row may hold edits its drawer item does not.
   instance.getState().actions.setHasUnsavedChanges(hasUnsavedChanges);
   return true;
}

/** Drops the instance and its pending save before the row goes: a late write would bring the row back. */
function discard(id: string): Promise<void> {
   discardPersistenceHandle(id);
   disposeInstance(id);
   return deleteCharacter(id);
}

/** Characters: a persistence handle debounce-saves each instance. The parked menu instance is never a tab. */
export const characterKind = {
   type: 'character',
   supportedOnMobile: true,
   mobileWeight: 1,
   linkTrail: 'afterOpen',
   importAccepts: ACCEPT_ENTITY_IMPORT,
   contributions: [
      { id: 'character.toggleEdit', capability: 'toggleEdit', icon: 'edit', label: 'WorkspacePage.SidebarMenu.editMode', order: 1, section: 'mode', tutorialAnchor: 'edit-mode-toggle', sectionAnchor: 'menu-edit-drawer-buttons' },
      { id: 'character.save', capability: 'save', icon: 'save', label: 'WorkspacePage.SidebarMenu.saveToDrawer', order: 2, section: 'file', tutorialAnchor: 'save-character-button' },
      { id: 'character.saveAs', capability: 'saveAs', icon: 'saveAll', label: 'WorkspacePage.SidebarMenu.saveToDrawerAs', order: 3, section: 'file', tutorialAnchor: 'save-character-as-button' },
      { id: 'character.exportFile', capability: 'exportFile', icon: 'upload', label: 'WorkspacePage.SidebarMenu.exportCharacter', order: 4, section: 'file', tutorialAnchor: 'export-character-button' },
      { id: 'character.exportPdf', capability: 'exportPdf', icon: 'fileDown', label: 'WorkspacePage.SidebarMenu.exportCharacterPdf', order: 5, section: 'file', tutorialAnchor: 'export-character-pdf-button' },
      { id: 'character.importFile', capability: 'importFile', icon: 'download', label: 'WorkspacePage.SidebarMenu.importCharacter', order: 6, section: 'file', tutorialAnchor: 'import-character-button' },
      { id: 'character.updateFromFile', capability: 'updateFromFile', icon: 'refresh', label: 'WorkspacePage.SidebarMenu.updateCharacter', order: 7, section: 'file' },
      { id: 'character.importComponent', capability: 'importComponent', icon: 'layers', label: 'WorkspacePage.SidebarMenu.importComponent', order: 8, section: 'file', tutorialAnchor: 'import-component-button' },
      { id: 'character.reset', capability: 'reset', icon: 'trash', label: 'WorkspacePage.SidebarMenu.resetCharacter', order: 9, section: 'destructive', tutorialAnchor: 'reset-character-button' },
   ],

   open: async (id, show) => {
      await hydrate(id);
      show();
   },
   findStored: async (id) => {
      const record = await getCharacter(id);
      if (record) {
         const hasUnsavedChanges = await deriveUnsavedFlag({ kind: 'character', data: record.character }, record.drawerItemId);
         return {
            reopen: async (actions) => {
               actions.openCharacterTab(record.character, record.drawerItemId ?? undefined);
               // A linked character opens clean, but its working row may hold edits its drawer item does not.
               if (hasUnsavedChanges) peekInstance(id)?.getState().actions.setHasUnsavedChanges(true);
            },
         };
      }

      const drawerItemId = (await getCharacterItemIdMap()).get(id);
      const item = drawerItemId ? await getItem(drawerItemId) : undefined;
      return item ? { reopen: async (actions) => actions.openCharacterTab(item.content as Character, drawerItemId) } : null;
   },

   hydrate,
   load: async (id) => void (await hydrate(id)),
   ensureInstance: (id) => void getOrCreateInstance(id),
   isLoaded: (id) => (peekInstance(id)?.getState().character ?? null) !== null,
   instanceIds: () => getCharacterInstanceIds(),
   activate: (id) => {
      if (id === null) getMenuFallbackInstance();
      setActiveInstance(id ?? SINGLE_ACTIVE_INSTANCE_ID);
   },
   undoTarget: () => {
      const store = getActiveCharacterStore();
      return store && characterUndoTarget(() => store);
   },

   readName: ({ id }) => peekInstance(id)?.getState().character?.name ?? '',
   tabLabel: (id) => {
      const state = peekInstance(id)?.getState();
      return state?.character ? { title: state.character.name, game: state.character.game, dirty: state.hasUnsavedChanges } : null;
   },
   isDirty: (id) => hasUnsavedWork({ id, type: 'character' }),
   windowOwner: (id) => ({ kind: 'sheet', name: peekInstance(id)?.getState().character?.name }),

   markSaved: (id) => getOrCreateInstance(id).getState().actions.setHasUnsavedChanges(false),
   flush: flushPersistenceHandle,
   dispose: (id) => {
      // The row stays, so a save still pending lands before the handle goes.
      detachPersistenceHandle(id);
      disposeInstance(id);
   },
   close: async (id) => {
      try {
         await discard(id);
      } catch (error) {
         console.error('Failed to delete closed character record:', error);
      }
   },
   discard,
} satisfies WorkspaceKind;
