// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { exportCharacterSheet } from '@/lib/utils/export-import';
import { harmonizeData } from '@/lib/harmonization';
import { getActiveCharacterStore } from '@/lib/character/characterStoreRegistry';
import { COMPONENT_TYPES, importComponent as addComponentFile } from '@/lib/character/importComponent';
import { reIdCharacterAggregate } from '@/lib/character/reIdCharacterAggregate';
import { openPickedFile, readUpdateFile } from './sidebarFiles';

// -- Store and Hook Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Type Imports --
import type { Character } from '@/lib/types/character';
import type { ExportFile } from '@/lib/utils/export-import';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { FileOpeners } from './sidebarFiles';

const activeCharacter = () => getActiveCharacterStore()?.getState().character ?? null;

/** The file commands of the character sheet: export, import, import a component, and update in place. */
export function useCharacterFileIO() {
   const { t } = useTranslation();
   const { openCharacterTab } = useTabManagerActions();
   // Parsed and waiting for the confirm. It keeps the file's id until then.
   const [pending, setPending] = useState<Character | null>(null);

   const exportFile = async () => {
      const character = activeCharacter();
      if (!character) return;
      try {
         await exportCharacterSheet(character);
         toast.success(t('Notifications.character.exported'));
      } catch {
         toast.error(t('Notifications.general.exportError'));
      }
   };

   const openers: FileOpeners = {
      FULL_CHARACTER_SHEET: ({ content, fileType }) => {
         // An import is a fresh entity: re-id so it can't collide with an open tab or overwrite an existing
         // working row. The aggregate re-id keeps the card/journal order and journal bookmarks intact.
         openCharacterTab(reIdCharacterAggregate(harmonizeData(content, fileType) as Character));
         toast.success(t('Notifications.character.imported'));
      },
   };
   const importFile = (file: File) => openPickedFile(file, openers, t);

   const importComponent = (file: File) => {
      // The sheet the file was picked for, whichever tab is active once it is read.
      const sheet = getActiveCharacterStore();
      const addToSheet = (imported: ExportFile) => {
         const { kind, messageKey } = addComponentFile(imported, sheet);
         toast[kind](t(messageKey));
      };
      return openPickedFile(file, Object.fromEntries(COMPONENT_TYPES.map((type) => [type, addToSheet])), t);
   };

   const updateFromFile = (file: File) => {
      const hasCharacter = activeCharacter() !== null;
      return readUpdateFile(file, {
         fileType: 'FULL_CHARACTER_SHEET',
         hasTarget: () => hasCharacter,
         stash: ({ content, fileType }) => setPending(harmonizeData(content, fileType) as Character),
      }, t);
   };

   const confirmUpdate = () => {
      const store = getActiveCharacterStore();
      const current = store?.getState().character;
      if (!pending || !store || !current) { setPending(null); return; }
      const { loadCharacter, setHasUnsavedChanges } = store.getState().actions;
      // Keep this character's identity + drawer link; take everything else from the file. The same id
      // means loadCharacter replaces the active tab's instance in place (no duplicate tab).
      loadCharacter({ ...pending, id: current.id, drawerItemId: current.drawerItemId }, current.drawerItemId);
      // Overwritten in the working store but not yet pushed to the drawer copy - mark dirty until Save.
      setHasUnsavedChanges(true);
      setPending(null);
      toast.success(t('Notifications.character.updated'));
   };

   const updateDialog: ConfirmDialog = {
      id: 'character.updateFromFile',
      isOpen: pending !== null,
      title: 'WorkspacePage.SidebarMenu.updateCharacterConfirmTitle',
      description: 'WorkspacePage.SidebarMenu.updateCharacterConfirmDescription',
      confirmLabel: 'WorkspacePage.SidebarMenu.updateConfirmButton',
      onConfirm: confirmUpdate,
      onClose: () => setPending(null),
   };

   return { openers, exportFile, importFile, importComponent, updateFromFile, updateDialog };
}
