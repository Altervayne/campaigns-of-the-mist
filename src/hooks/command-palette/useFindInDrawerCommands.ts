/*
 * Find in Drawer, one entry per workspace kind, offered when that workspace has a saved drawer item.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { FolderSearch } from 'lucide-react';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Store and Hook Imports --
import { useActiveNoteInstance } from '@/lib/notes/ActiveNoteStoreContext';
import { useActivePdfInstance } from '@/lib/pdf/ActivePdfStoreContext';
import { revealDrawerItem } from '@/lib/portals/revealDrawerItem';
import { getActiveBoardStore } from '@/lib/board/boardStoreRegistry';

// -- Type Imports --
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';
import type { Character } from '@/lib/types/character';

export function useFindInDrawerCommands(character: Character | null): ScopedCommand[] {
   const { t: t } = useTranslation();
   const { t: tNotifications } = useTranslation();
   const activeNote = useActiveNoteInstance();
   const activePdf = useActivePdfInstance();

   // Reveal the active workspace's saved drawer entry (open + navigate + pulse); a deleted item toasts.
   const findInDrawer = (drawerItemId: string) => void revealDrawerItem(drawerItemId, { onMissing: () => toast.error(tNotifications('Notifications.drawer.itemNotInDrawer')) });

   return [
      // Find-in-Drawer: jump to the active workspace's saved drawer entry. Each is gated on that workspace
      // having a saved id (mirroring the toolbar buttons); the active-tab scope keeps only the relevant one visible.
      ...(character?.drawerItemId ? [
         { id: 'findCharacterInDrawer', scope: 'character' as const, label: t('Common.findInDrawer'), keywords: ['find', 'locate', 'reveal', 'drawer', 'folder', 'character'], icon: FolderSearch, group: t('Common.characterSheet'), action: () => { if (character.drawerItemId) findInDrawer(character.drawerItemId); } },
      ] : []),
      ...(activeNote?.getState().drawerItemId ? [
         { id: 'findNoteInDrawer', scope: 'note' as const, label: t('Common.findInDrawer'), keywords: ['find', 'locate', 'reveal', 'drawer', 'folder', 'note'], icon: FolderSearch, group: t('CommandPalette.groups.note'), action: () => { const id = activeNote.getState().drawerItemId; if (id) findInDrawer(id); } },
      ] : []),
      ...(activePdf?.getState().drawerItemId ? [
         { id: 'findPdfInDrawer', scope: 'pdf' as const, label: t('Common.findInDrawer'), keywords: ['find', 'locate', 'reveal', 'drawer', 'folder', 'pdf'], icon: FolderSearch, group: t('CommandPalette.groups.pdf'), action: () => { const id = activePdf.getState().drawerItemId; if (id) findInDrawer(id); } },
      ] : []),
      ...(getActiveBoardStore()?.getState().drawerItemId ? [
         { id: 'findBoardInDrawer', scope: 'board' as const, label: t('Common.findInDrawer'), keywords: ['find', 'locate', 'reveal', 'drawer', 'folder', 'board'], icon: FolderSearch, group: t('CommandPalette.groups.tools'), action: () => { const id = getActiveBoardStore()?.getState().drawerItemId; if (id) findInDrawer(id); } },
      ] : []),
   ];
}
