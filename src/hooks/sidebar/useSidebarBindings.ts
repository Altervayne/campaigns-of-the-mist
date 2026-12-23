// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Component Imports --
import { ClearBoardControl } from '@/components/molecules/ClearBoardControl';

// -- Utils Imports --
import { isMarkdownFile } from '@/lib/notes/noteImport';
import { ACCEPT_WORKSPACE_IMPORT } from '@/lib/utils/fileAccept';
import { WORKSPACE_KINDS } from '@/lib/workspaceKind/registry';
import { FEATURE_UI } from '@features/ui';
import { openPickedFile } from './sidebarFiles';

// -- Store and Hook Imports --
import { useCharacterActions, useCharacterStore } from '@/lib/stores/characterStore';
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { useSaveToDrawer } from '@/hooks/useSaveToDrawer';
import { useBoardFileIO } from './useBoardFileIO';
import { useCharacterFileIO } from './useCharacterFileIO';
import { useNoteFileIO } from './useNoteFileIO';

// -- Type Imports --
import type { ComponentType } from 'react';
import type { FeatureTabType } from '@/features/feature';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { WorkspaceCapability, WorkspaceContribution } from '@/lib/workspaceKind/contributions';
import type { TabType } from '@/lib/workspaceKind/tabTypes';
import type { WorkspaceKind } from '@/lib/workspaceKind/workspaceKind';
import type { PickFile } from './useFilePicker';

/** What runs a capability: a handler for its button, or a control of its own when it needs state or a dialog. */
export type CapabilityBinding =
   | { run: () => void; isOn?: boolean; disabled?: boolean }
   | { Control: ComponentType<{ contribution: WorkspaceContribution; isCollapsed: boolean }> };

/** One binding per capability `Kind` contributes, no more and no less. */
export type BindingsOf<Kind extends WorkspaceKind> = Record<Kind['contributions'][number]['capability'], CapabilityBinding>;

export type KindBindings = Partial<Record<WorkspaceCapability, CapabilityBinding>>;

type SidebarBindings = {
   [Kind in Exclude<TabType, FeatureTabType>]: BindingsOf<(typeof WORKSPACE_KINDS)[Kind]>;
} & Partial<Record<FeatureTabType, KindBindings>>;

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
   // The list is fixed per build, so these hooks run in a constant order.
   const features = FEATURE_UI.map((feature) => ({ type: feature.type, ...feature.useSidebar({ saves, pickFile }) }));

   const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);

   const { character, board, note } = WORKSPACE_KINDS;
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
      ...Object.fromEntries(features.map((feature) => [feature.type, feature.bindings])),
   };

   // One import for any workspace file: the file's type picks the kind, and a plain .md becomes a note.
   const openWorkspaceFile = (file: File) => (isMarkdownFile(file.name)
      ? onImportNoteMarkdownFile(file)
      : openPickedFile(file, { ...characterIO.openers, ...boardIO.openers, ...noteIO.openers, ...Object.assign({}, ...features.map((feature) => feature.openers)) }, t));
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
   const dialogs = [resetDialog, characterIO.updateDialog, boardIO.updateDialog, noteIO.updateDialog, ...features.flatMap(({ dialog }) => dialog ?? [])];

   return { bindings, importWorkspace, dialogs };
}
