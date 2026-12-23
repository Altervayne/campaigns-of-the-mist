/*
 * The Export palette group: file exports and drawer saves for the active workspace, plus the whole drawer and
 * the full backup.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { FileUp, FileDown, Save, SaveAll, DatabaseBackup } from 'lucide-react';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { exportCharacterSheet, exportDrawer, exportToFile, generateExportFilename } from '@/lib/utils/export-import';
import { exportFullBackup } from '@/lib/backup/fullBackup';
import { exportMapById } from '@/lib/maps/mapExport';
import { collectBoardEmbeddedEntities } from '@/lib/board/collectBoardEmbeddedEntities';
import { collectExportedTags } from '@/lib/tags/tagPortability';

// -- Store and Hook Imports --
import { useMapStore } from '@/lib/stores/mapStore';
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';
import { exportEntireDrawerAsNestedTree, getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { getActiveBoardStore } from '@/lib/board/boardStoreRegistry';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';
import type { useSaveToDrawer } from '@/hooks/useSaveToDrawer';
import type { Board } from '@/lib/types/board';
import type { Character } from '@/lib/types/character';

interface ExportCommandArgs extends Pick<ReturnType<typeof useSaveToDrawer>, 'saveCharacterToDrawer' | 'saveBoardToDrawer' | 'saveMapToDrawer'> {
   character: Character | null;
   onExportNoteMarkdown: () => void;
}

export function useExportCommands({ character, onExportNoteMarkdown, saveCharacterToDrawer, saveBoardToDrawer, saveMapToDrawer }: ExportCommandArgs): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { t: tNotifications } = useTranslation();
   const { requestBoardAction, setExportPdfDialogOpen } = useAppGeneralStateActions();

   const handleExportCharacter = async () => {
      if (!character) {
         toast.error(tNotifications('Notifications.character.exportFailedNoChar'));
         return;
      };
      try {
         await exportCharacterSheet(character);
         toast.success(tNotifications('Notifications.character.exported'));
      } catch {
         toast.error(tNotifications('Notifications.general.exportError'));
      }
   };

   const handleExportDrawer = async () => {
      try {
         const drawer = await exportEntireDrawerAsNestedTree();
         await exportDrawer(drawer);
         toast.success(tNotifications('Notifications.drawer.exported'));
      } catch {
         toast.error(tNotifications('Notifications.drawer.actionFailed'));
      }
   };

   const handleExportBackup = async () => {
      try {
         await exportFullBackup();
         toast.success(tNotifications('Notifications.backup.exported'));
      } catch {
         toast.error(tNotifications('Notifications.backup.exportFailed'));
      }
   };

   // Export the LIVE active board (unsaved edits included), embedding its referenced characters so the
   // board survives on another machine. `exportToFile` folds each character's portrait into the asset map.
   const handleExportBoard = async () => {
      const store = getActiveBoardStore();
      if (!store) return;
      try {
         const s = store.getState();
         const board: Board = { id: s.boardId!, name: s.name, viewport: s.viewport, grid: s.grid, background: s.background, nextLayerSeq: s.nextLayerSeq, items: Object.values(s.items) };
         const embedded = await collectBoardEmbeddedEntities(board);
         const fileName = generateExportFilename('NEUTRAL', 'FULL_BOARD', board.name);
         // Carry a linked board's tag membership (its drawer item's tags), re-applied on a drawer import.
         const tags = s.drawerItemId ? await collectExportedTags([{ entityType: 'drawerItem', entityId: s.drawerItemId }]) : undefined;
         await exportToFile(board, 'FULL_BOARD', 'NEUTRAL', fileName, embedded, tags);
         toast.success(tNotifications('Notifications.board.exported'));
      } catch {
         toast.error(tNotifications('Notifications.general.exportError'));
      }
   };

   // Export the active map's tree as a self-contained file. A map persists optimistically, so this exports
   // from the store's root id (no live/unsaved distinction like the board's).
   const handleExportMap = async () => {
      const rootMapId = useMapStore.getState().activeMapId;
      if (!rootMapId) return;
      try {
         // Resolve the map's drawer item so its own whole-map tag travels alongside the locations' tags.
         const drawerItemId = (await getMapItemIdMap()).get(rootMapId);
         await exportMapById(rootMapId, drawerItemId);
         toast.success(tNotifications('Notifications.map.fileExported'));
      } catch {
         toast.error(tNotifications('Notifications.general.exportError'));
      }
   };

   return [
      { id: 'exportCharacter', scope: 'character', label: t('CommandPalette.commands.exportCharacter'), keywords: ['export', 'character', 'save'], icon: FileUp, group: t('CommandPalette.groups.export'), action: handleExportCharacter },
      { id: 'exportCharacterPdf', scope: 'character', label: t('CommandPalette.commands.exportCharacterPdf'), keywords: ['export', 'character', 'pdf', 'print', 'sheet'], icon: FileDown, group: t('CommandPalette.groups.export'), action: () => setExportPdfDialogOpen(true) },
      { id: 'saveCharacterToDrawer', scope: 'character', label: t('CommandPalette.commands.saveCharacterToDrawer'), keywords: ['save', 'drawer', 'store', 'persist', 'character'], icon: Save, group: t('CommandPalette.groups.export'), action: saveCharacterToDrawer },
      { id: 'exportBoard', scope: 'board', label: t('CommandPalette.commands.exportBoard'), keywords: ['export', 'board', 'save', 'file', '.cotm'], icon: FileUp, group: t('CommandPalette.groups.export'), action: handleExportBoard },
      { id: 'saveBoardToDrawer', scope: 'board', label: t('CommandPalette.commands.saveBoardToDrawer'), keywords: ['save', 'drawer', 'store', 'persist', 'board'], icon: Save, group: t('CommandPalette.groups.export'), action: saveBoardToDrawer },
      { id: 'exportMap', scope: 'map', label: t('CommandPalette.commands.exportMap'), keywords: ['export', 'map', 'save', 'file', '.cotm'], icon: FileUp, group: t('CommandPalette.groups.export'), action: handleExportMap },
      { id: 'saveMapToDrawer', scope: 'map', label: t('CommandPalette.commands.saveMapToDrawer'), keywords: ['save', 'drawer', 'store', 'persist', 'map'], icon: Save, group: t('CommandPalette.groups.export'), action: saveMapToDrawer },
      // The selected board card/tracker copy saves to the drawer. The canvas owns the selection, so both
      // route through requestBoardAction (like createChallengeOnBoard); the board guards an unusable selection.
      { id: 'saveItemToDrawer', scope: 'board', label: t('CommandPalette.commands.saveItemToDrawer'), keywords: ['save', 'drawer', 'store', 'persist', 'item', 'card', 'tracker'], icon: Save, group: t('CommandPalette.groups.export'), action: () => requestBoardAction('saveItemToDrawer') },
      { id: 'saveItemToDrawerAs', scope: 'board', label: t('CommandPalette.commands.saveItemToDrawerAs'), keywords: ['save', 'as', 'drawer', 'store', 'fork', 'copy', 'item', 'card', 'tracker'], icon: SaveAll, group: t('CommandPalette.groups.export'), action: () => requestBoardAction('saveItemToDrawerAs') },
      { id: 'exportDrawer', scope: 'global', label: t('CommandPalette.commands.exportDrawer'), keywords: ['export', 'drawer', 'save'], icon: FileUp, group: t('CommandPalette.groups.export'), action: handleExportDrawer },
      // Full app backup (every store + settings) as one file. Restore is destructive, so it stays button-only in Data settings.
      { id: 'exportBackup', scope: 'global', label: t('CommandPalette.commands.exportBackup'), keywords: ['backup', 'export', 'full', 'everything', 'data', 'save'], icon: DatabaseBackup, group: t('CommandPalette.groups.export'), action: handleExportBackup },
      // Plain-`.md` note export, alongside the full-fidelity `.cotm` note path. Needs an active note
      // (note scope). Markdown IMPORT rides the existing "Import Note" picker (routed by extension), so
      // it has no separate command.
      { id: 'exportNoteMarkdown', scope: 'note', label: t('CommandPalette.commands.exportNoteMarkdown'), keywords: ['export', 'note', 'markdown', 'md', 'text'], icon: FileUp, group: t('CommandPalette.groups.export'), action: onExportNoteMarkdown },
   ];
}
