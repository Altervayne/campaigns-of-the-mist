// -- React Imports --
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Store Imports --
import { useAppGeneralStateStore } from '@/lib/stores/appGeneralStateStore';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Utils Imports --
import { saveBoardItemAsToDrawer } from '@/lib/board/boardItemSaveBack';
import { subscribeDrawerItemChanges } from '@/lib/drawer/drawerItemChangeBus';
import { getFolder, getItem } from '@/lib/drawer/drawerRepository';
import { addressKey } from '@/lib/elementWindow/elementAddress';
import { elementWindowRect } from '@/lib/elementWindow/elementWindowDom';
import { revealDrawerItem } from '@/lib/portals/revealDrawerItem';

// -- Type Imports --
import type { ElementAddress } from '@/lib/elementWindow/elementAddress';
import type { DrawerItemContent } from '@/lib/types/drawer';

/** What a working copy is made from: the content to save and the folder the source sits in (null at root). */
export interface WorkingCopySource {
   content: DrawerItemContent;
   parentFolderId: string | null;
}

/** A folder that still exists, else undefined so the copy lands at the drawer root. */
async function liveFolderId(folderId: string | null): Promise<string | undefined> {
   if (!folderId) return undefined;
   return (await getFolder(folderId)) ? folderId : undefined;
}

/*
 * Make a working copy / Save a copy of a drawer window's content. The copy goes through the drawer's naming
 * flow under a preset id, beside its source; once the change bus reports that id and the row is really
 * there, the window is re-addressed to it and `onBound` runs. A cancelled naming creates nothing, so the
 * window stays as it was. The bus subscription lives as long as the window and only the latest request is
 * watched.
 */
export function useWorkingCopy(windowKey: string, onBound: () => void): (source: WorkingCopySource) => void {
   const { t } = useTranslation();
   const windowKeyRef = useRef(windowKey);
   const onBoundRef = useRef(onBound);
   useEffect(() => {
      windowKeyRef.current = windowKey;
      onBoundRef.current = onBound;
   });
   const presetIdRef = useRef<string | null>(null);

   useEffect(() => {
      let active = true;
      const unsubscribe = subscribeDrawerItemChanges((change) => {
         const presetId = presetIdRef.current;
         if (!presetId || !change.ids.has(presetId)) return;
         presetIdRef.current = null;
         void getItem(presetId).then((row) => {
            if (!active || !row) return;
            const address: ElementAddress = { kind: 'drawerItem', itemId: presetId };
            const { windows, actions } = useElementWindowStore.getState();
            // A copy already open in another window is focused there; this window keeps its source.
            const openElsewhere = windows.some((entry) => entry.key === addressKey(address));
            const handoff = { rect: elementWindowRect(windowKeyRef.current), unlocked: true };
            if (actions.rebind(windowKeyRef.current, address, handoff) === null) return;
            if (!openElsewhere) onBoundRef.current();
            void revealDrawerItem(presetId, { onMissing: () => {} });
         });
      });
      return () => {
         active = false;
         unsubscribe();
      };
   }, []);

   return useCallback((source: WorkingCopySource) => {
      void liveFolderId(source.parentFolderId).then((folderId) => {
         const presetId = saveBoardItemAsToDrawer(source.content, folderId);
         if (!presetId) {
            toast.error(t('Notifications.drawer.actionFailed'));
            return;
         }
         presetIdRef.current = presetId;
         // The naming window renders inside the drawer.
         const general = useAppGeneralStateStore.getState();
         if (!general.isDrawerOpen) general.actions.setDrawerOpen(true);
      });
   }, [t]);
}
