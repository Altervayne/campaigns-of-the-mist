// -- React Imports --
import { useEffect, useState, useSyncExternalStore } from 'react';

// -- Data Imports --
import { getDrawerContentVersion, subscribeDrawerContentVersion } from '@/hooks/drawer/useDrawerItemContent';
import { getItem } from '@/lib/drawer/drawerRepository';
import { hasKeptFile } from '@/lib/keptFiles/keptFileRepository';
import { mayOpenKeptFile } from '@/lib/keptFiles/readDrawerFile';
import { itemUnavailableReason, keptFileUnavailableReason } from '@/lib/drawer/unavailableReason';

// -- Type Imports --
import type { UnavailableReason } from '@/lib/drawer/unavailableReason';
import type { GeneralItemType, KeptFileContent } from '@/lib/types/drawer';

/** What there is to say about an item that does not open the usual way. */
interface ItemNote {
   reason: UnavailableReason | null;
   /** The message key of its line, or null while a kept file is read and for an item with nothing to say. */
   lineKey: string | null;
}

const NOTHING: ItemNote = { reason: null, lineKey: null };

export function useItemNote(itemId: string, type: GeneralItemType): ItemNote {
   const version = useSyncExternalStore(subscribeDrawerContentVersion, getDrawerContentVersion);
   const [kept, setKept] = useState<ItemNote>(NOTHING);

   useEffect(() => {
      if (type !== 'KEPT_FILE') return;
      let isCurrent = true;
      void (async () => {
         const item = await getItem(itemId);
         if (item?.type !== 'KEPT_FILE') return;
         const content = item.content as KeptFileContent;
         const isStored = await hasKeptFile(content.payloadHash);
         const reason = keptFileUnavailableReason(content);
         const lineKey = !isStored ? 'Drawer.Types.keptFileMissing'
            : reason ? `Unavailable.${reason}`
               : mayOpenKeptFile(content) ? 'Drawer.Types.keptMayOpen' : 'Drawer.Types.keptAsIs';
         if (isCurrent) setKept({ reason, lineKey });
      })().catch(() => {});
      return () => {
         isCurrent = false;
      };
   }, [itemId, type, version]);

   if (type === 'KEPT_FILE') return kept;
   const reason = itemUnavailableReason(type);
   return reason ? { reason, lineKey: `Unavailable.${reason}` } : NOTHING;
}
