// -- React Imports --
import { useCallback, useRef, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Hook Imports --
import { useFileDrop } from '@/hooks/useFileDrop';

// -- Utils Imports --
import { importFromFile } from '@/lib/utils/export-import';
import { importErrorKey } from '@/lib/utils/importCompatibility';
import { harmonizeData } from '@/lib/harmonization';
import { importComponent } from '@/lib/character/importComponent';
import { reIdCharacterAggregate } from '@/lib/character/reIdCharacterAggregate';
import { importBoard } from '@/lib/board/boardRepository';
import { prepareImportedBoard } from '@/lib/board/importBoardReferencedCharacters';
import { useThemeImport } from '@/lib/theme/useThemeImport';
import { ACCEPT_SHEET_IMPORT } from '@/lib/utils/fileAccept';

// -- Store Imports --
import { useActiveCharacterInstance } from '@/lib/character/ActiveCharacterStoreContext';
import { useTabManagerActions } from '@/lib/character/tabManagerStore';
import { useAppSettingsActions } from '@/lib/stores/appSettingsStore';
import { useDrawerActions } from '@/lib/stores/drawerStore';

// -- Type Imports --
import type { Character } from '@/lib/types/character';
import type { Board } from '@/lib/types/board';



/**
 * Universal file import for the character sheet, behind both a drop zone and a
 * file picker.
 *
 * Parses and harmonizes a .cotm/.json file, then routes by type: a full character
 * sheet or board opens as a tab (the board rehydrates its referenced characters),
 * a custom theme is added and selected, and anything else goes to `importComponent`,
 * which adds a card or tracker to the loaded character or refuses the file. The drop
 * zone and the picker share the same `importFile` router.
 *
 * @returns The dropzone root props and active-drag flag, plus the picker plumbing:
 *   `triggerImport` (opens the OS picker), the change handler, and the form/input refs.
 */
export function useCharacterSheetFileImport() {
   const { t: tNotifications } = useTranslation();
   const characterStore = useActiveCharacterInstance();
   const { openCharacterTab, openBoardTab } = useTabManagerActions();
   const { setContextualGame } = useAppSettingsActions();
   const { reloadCurrentFolder } = useDrawerActions();
   const importTheme = useThemeImport();

   const formRef = useRef<HTMLFormElement>(null);
   const fileInputRef = useRef<HTMLInputElement>(null);

   const importFile = useCallback(async (file: File) => {
      try {
         const importedData = await importFromFile(file);
         const { fileType } = importedData;

         // ==================
         //  Full character sheet
         // ==================
         if (fileType === 'FULL_CHARACTER_SHEET') {
            // An imported file is a fresh, independent copy: re-id the aggregate (cross-ref-safe, keeping the
            // sheet-layout manifest + journal bookmarks consistent) so re-importing the same file opens a NEW
            // tab instead of silently focusing the source, and a file's id can't collide with an already-open
            // autosaved instance or a board's characterId reference. Mirrors the mobile import path.
            const characterData = reIdCharacterAggregate(harmonizeData(importedData.content, fileType) as Character);
            openCharacterTab(characterData);
            setContextualGame(characterData.game);
            toast.success(tNotifications('Notifications.character.imported'));
            return;
         }

         // ==================
         //  Full board (character-independent; always imported as a NEW board)
         // ==================
         if (fileType === 'FULL_BOARD') {
            const board = harmonizeData(importedData.content, fileType) as Board;
            // Rehydrate the board's referenced characters (link existing / recreate absent, ids kept),
            // re-id for a fresh independent copy, then rewire the elements to the local characters.
            const prepared = await prepareImportedBoard(
               board,
               importedData.embedded,
               tNotifications('Drawer.importedFromBoardFolder', { board: board.name }),
            );
            await importBoard(prepared);
            // The import may have written an "Imported from {board}" folder straight to the DB;
            // re-read the current view so it shows without an app reload (a no-op on a pure link).
            await reloadCurrentFolder();
            await openBoardTab(prepared.id);
            // Opened as an unlinked tab (no drawer item yet), so any file `tags` re-apply through the
            // drawer import path, not here.
            toast.success(tNotifications('Notifications.board.imported'));
            return;
         }

         // ==================
         //  Custom theme (character-independent; always imported as a NEW custom and selected)
         // ==================
         if (fileType === 'CUSTOM_THEME') {
            importTheme(importedData);
            return;
         }

         // ==================
         //  Individual card or tracker
         // ==================
         const { kind, messageKey } = importComponent(importedData, characterStore);
         toast[kind](tNotifications(messageKey));

      } catch (error) {
         console.error("Failed to import file:", error);
         toast.error(tNotifications(importErrorKey(error)));
      }
   }, [characterStore, openCharacterTab, openBoardTab, setContextualGame, reloadCurrentFolder, importTheme, tNotifications]);

   const onFiles = useCallback((files: File[]) => {
      importFile(files[0]);
   }, [importFile]);

   // Drop-only: the picker path below (its own hidden input + `triggerImport`) handles clicks.
   const { getRootProps, isDragActive } = useFileDrop({
      onFiles,
      accept: ACCEPT_SHEET_IMPORT,
      noClick: true,
   });

   // Picker path: the change handler routes the pick through the same `importFile`, then
   // resets the form so re-picking the same file fires `change` again.
   const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) await importFile(file);
      formRef.current?.reset();
   };

   const triggerImport = () => fileInputRef.current?.click();

   return { getRootProps, isDragActive, handleFileSelected, triggerImport, formRef, fileInputRef };
}
