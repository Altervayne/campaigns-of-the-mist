// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Component Imports --
import { ClearBoardControl } from '@/components/molecules/ClearBoardControl';
import { MapModeToggle } from '@/components/organisms/sidebar/MapModeToggle';

// -- Utils Imports --
import { isMarkdownFile } from '@/lib/notes/noteImport';
import { ACCEPT_WORKSPACE_IMPORT } from '@/lib/utils/fileAccept';
import { WORKSPACE_KINDS } from '@/lib/workspaceKind/registry';
import { openPickedFile } from './sidebarFiles';

// -- Store and Hook Imports --
import { useCharacterActions, useCharacterStore } from '@/lib/stores/characterStore';
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { useSaveToDrawer } from '@/hooks/useSaveToDrawer';
import { useBoardFileIO } from './useBoardFileIO';
import { useCharacterFileIO } from './useCharacterFileIO';
import { useMapFileIO } from './useMapFileIO';
import { useNoteFileIO } from './useNoteFileIO';
import { usePdfFileIO } from './usePdfFileIO';

// -- Type Imports --
import type { ComponentType } from 'react';
import type { FeatureTabType } from '@/features/feature';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { WorkspaceContribution } from '@/lib/workspaceKind/contributions';
import type { mapKind } from '@/lib/workspaceKind/mapKind';
import type { pdfKind } from '@/lib/workspaceKind/pdfKind';
import type { TabType } from '@/lib/workspaceKind/tabTypes';
import type { PickFile } from './useFilePicker';

/** What runs a capability: a handler for its button, or a control of its own when it needs state or a dialog. */
export type CapabilityBinding =
   | { run: () => void; isOn?: boolean; disabled?: boolean }
   | { Control: ComponentType<{ contribution: WorkspaceContribution; isCollapsed: boolean }> };

/** The descriptor of each kind, a feature's own one included: the registry only knows it as optional. */
type KindDescriptors = Omit<typeof WORKSPACE_KINDS, FeatureTabType> & { pdf: typeof pdfKind; map: typeof mapKind };

/** One binding per capability each kind contributes, no more and no less. */
type SidebarBindings = {
   [Kind in TabType]: Record<KindDescriptors[Kind]['contributions'][number]['capability'], CapabilityBinding>;
};

interface UseSidebarBindingsArgs {
   pickFile: PickFile;
   isEditing: boolean;
   onToggleEditing: () => void;
   onExportNoteMarkdown: () => void;
   onImportNoteMarkdownFile: (file: File) => Promise<void>;
}

/**
 * Everything the sidebar's commands run, and the confirms they raise. Call it where it stays mounted across tab
 * switches: an import opens a tab of another kind before it is done.
 */
export function useSidebarBindings({ pickFile, isEditing, onToggleEditing, onExportNoteMarkdown, onImportNoteMarkdownFile }: UseSidebarBindingsArgs) {
   const { t } = useTranslation();

   const hasCharacter = useCharacterStore((state) => state.character !== null);
   const { resetCharacter } = useCharacterActions();
   const { setExportPdfDialogOpen } = useAppGeneralStateActions();

   // Save-to-drawer (Save + Save-As) lives in a shared hook so the sidebar and the command palette drive one
   // implementation.
   const saves = useSaveToDrawer();
   const characterIO = useCharacterFileIO();
   const boardIO = useBoardFileIO();
   const noteIO = useNoteFileIO(onImportNoteMarkdownFile);
   const pdfIO = usePdfFileIO();
   const mapIO = useMapFileIO();

   const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);

   const { character, board, note, map } = WORKSPACE_KINDS;
   const mapImportAccepts = map?.importAccepts ?? '';
   const bindings: SidebarBindings = {
      character: {
         toggleEdit: { run: onToggleEditing, isOn: isEditing },
         save: { run: saves.saveCharacterToDrawer },
         saveAs: { run: saves.saveCharacterAsToDrawer },
         exportFile: { run: characterIO.exportFile },
         exportPdf: { run: () => setExportPdfDialogOpen(true) },
         importFile: { run: () => pickFile(character.importAccepts, characterIO.importFile) },
         updateFromFile: { run: () => pickFile(character.importAccepts, characterIO.updateFromFile) },
         importComponent: { run: () => pickFile(character.importAccepts, characterIO.importComponent) },
         reset: { run: () => setIsResetDialogOpen(true), disabled: !hasCharacter },
      },
      board: {
         save: { run: saves.saveBoardToDrawer },
         saveAs: { run: saves.saveBoardAsToDrawer },
         exportFile: { run: boardIO.exportFile },
         importFile: { run: () => pickFile(board.importAccepts, boardIO.importFile) },
         updateFromFile: { run: () => pickFile(board.importAccepts, boardIO.updateFromFile) },
         clear: { Control: ClearBoardControl },
      },
      note: {
         save: { run: saves.saveNoteToDrawer },
         saveAs: { run: saves.saveNoteAsToDrawer },
         exportFile: { run: noteIO.exportFile },
         importFile: { run: () => pickFile(note.importAccepts, noteIO.importFile) },
         exportMarkdown: { run: onExportNoteMarkdown },
         updateFromFile: { run: () => pickFile(note.importAccepts, noteIO.updateFromFile) },
      },
      pdf: {
         save: { run: saves.savePdfToDrawer },
         exportFile: { run: pdfIO.exportFile },
         exportAnnotations: { run: pdfIO.exportAnnotations },
         applyAnnotations: { run: pdfIO.applyAnnotations },
      },
      map: {
         toggleEdit: { Control: MapModeToggle },
         save: { run: saves.saveMapToDrawer },
         saveAs: { run: saves.saveMapAsToDrawer },
         exportFile: { run: mapIO.exportFile },
         importFile: { run: () => pickFile(mapImportAccepts, mapIO.importFile) },
         updateFromFile: { run: () => pickFile(mapImportAccepts, mapIO.updateFromFile) },
      },
   };

   // One import for any workspace file: the file's type picks the kind, and a plain .md becomes a note.
   const openWorkspaceFile = (file: File) => (isMarkdownFile(file.name)
      ? onImportNoteMarkdownFile(file)
      : openPickedFile(file, { ...characterIO.openers, ...boardIO.openers, ...noteIO.openers, ...mapIO.openers }, t));
   const importWorkspace = () => pickFile(ACCEPT_WORKSPACE_IMPORT, openWorkspaceFile);

   const resetDialog: ConfirmDialog = {
      id: 'character.reset',
      isOpen: isResetDialogOpen,
      title: 'WorkspacePage.SidebarMenu.resetConfirmTitle',
      description: 'WorkspacePage.SidebarMenu.resetConfirmDescription',
      confirmLabel: 'WorkspacePage.SidebarMenu.resetConfirmButton',
      onConfirm: () => {
         resetCharacter();
         toast.success(t('Notifications.character.reset'));
      },
      onClose: () => setIsResetDialogOpen(false),
   };
   const dialogs = [resetDialog, characterIO.updateDialog, boardIO.updateDialog, noteIO.updateDialog, mapIO.updateDialog];

   return { bindings, importWorkspace, dialogs };
}
