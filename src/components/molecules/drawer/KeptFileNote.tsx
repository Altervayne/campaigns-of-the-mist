// -- React Imports --
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { File } from 'lucide-react';

// -- Data Imports --
import { getDrawerContentVersion, subscribeDrawerContentVersion } from '@/hooks/drawer/useDrawerItemContent';
import { getItem } from '@/lib/drawer/drawerRepository';
import { hasKeptFile } from '@/lib/keptFiles/keptFileRepository';
import { mayOpenKeptFile } from '@/lib/keptFiles/readDrawerFile';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { KeptFileContent } from '@/lib/types/drawer';

/** One muted line saying a file is kept as is and whether this version may open it, or that it is missing. */
export function KeptFileNote({ itemId, className }: { itemId: string; className?: string }) {
   const { t } = useTranslation();
   const version = useSyncExternalStore(subscribeDrawerContentVersion, getDrawerContentVersion);
   const [lineKey, setLineKey] = useState<string | null>(null);

   useEffect(() => {
      let isCurrent = true;
      void (async () => {
         const item = await getItem(itemId);
         if (item?.type !== 'KEPT_FILE') return;
         const content = item.content as KeptFileContent;
         const isStored = await hasKeptFile(content.payloadHash);
         if (isCurrent) setLineKey(!isStored ? 'keptFileMissing' : mayOpenKeptFile(content) ? 'keptMayOpen' : 'keptAsIs');
      })().catch(() => {});
      return () => {
         isCurrent = false;
      };
   }, [itemId, version]);

   return <p className={cn('min-h-4 text-xs text-muted-foreground', className)}>{lineKey && t(`Drawer.Types.${lineKey}`)}</p>;
}

/** The preview of a kept file: a plain file and the line. */
export function KeptFilePreview({ itemId }: { itemId: string }) {
   return (
      <div className="flex h-25 w-62.5 flex-col items-center justify-center gap-2 rounded-md bg-popover/50 p-4 text-center text-muted-foreground">
         <File className="h-8 w-8" aria-hidden />
         <KeptFileNote itemId={itemId} />
      </div>
   );
}
