// -- React Imports --
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';

// -- Icon Imports --
import { Folder } from 'lucide-react';

// -- Data Imports --
import { queryItems } from '@/lib/drawer/drawerRepository';
import { folderPathNames, getDrawerFolderTreeVersion, subscribeDrawerFolderTree } from '@/lib/drawer/drawerFolderTree';
import { itemTypesWithCapability } from '@/lib/drawer/drawerItemCapabilities';

// -- Utils Imports --
import { getItemTypeLabelKey } from '@/lib/utils/drawer-icons';

// -- Local Imports --
import { commonItemClass } from '../constants';

// -- Type Imports --
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';

interface OpenElementWindow_PickPageProps {
   onSelect: (item: DrawerItemSummary) => void;
}

/**
 * Lists the saved drawer items an element window can host, most recently edited first. Each row carries a type
 * badge, the name, and the folder path; the palette filter narrows on all three (they ride the row value).
 */
export const OpenElementWindow_PickPage = ({ onSelect }: OpenElementWindow_PickPageProps) => {
   const { t } = useTranslation();
   const [items, setItems] = useState<DrawerItemSummary[]>([]);
   const folderTreeVersion = useSyncExternalStore(subscribeDrawerFolderTree, getDrawerFolderTreeVersion);

   useEffect(() => {
      let alive = true;
      void queryItems({ types: itemTypesWithCapability('OPEN_IN_WINDOW'), sort: { by: 'updatedAt', direction: 'desc' } }).then((list) => {
         if (alive) setItems(list);
      });
      return () => { alive = false; };
   }, []);

   return (
      <Command.Group heading={t('CommandPalette.commands.openElementWindow')}>
         {items.map((item) => {
            const name = item.name.trim() || t('Tabs.untitled');
            const typeLabel = t(`Drawer.Types.${getItemTypeLabelKey(item.game, item.type)}`);
            const path = folderTreeVersion > 0 ? folderPathNames(item.parentFolderId).join(' > ') : '';
            return (
               <Command.Item key={item.id} value={`${name} ${typeLabel} ${path}`} onSelect={() => onSelect(item)} className={commonItemClass}>
                  <span className="mr-2 shrink-0 rounded bg-muted px-1.5 py-px text-[10px] font-bold tracking-wide text-muted-foreground uppercase">{typeLabel}</span>
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  {path && (
                     <span className="ml-3 flex max-w-[40%] shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Folder className="h-3 w-3 shrink-0" />
                        <span className="truncate">{path}</span>
                     </span>
                  )}
               </Command.Item>
            );
         })}
      </Command.Group>
   );
};
