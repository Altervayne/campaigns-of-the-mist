// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';

// -- Utils Imports --
import { getItemTypeIconComponent } from '@/lib/utils/drawer-icons';

// -- Local Imports --
import { ITEM_CLASS } from './linkPickerStyles';

// -- Type Imports --
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';

/**
 * Compact one-line breadcrumb for a folder path: `''` at root, the leaf alone for one level, `Root / Leaf`
 * for two, `Root / ... / Leaf` once deeper - so even a long path never blows out the row.
 */
function formatFolderPath(names: string[]): string {
   if (names.length === 0) return '';
   if (names.length === 1) return names[0];
   if (names.length === 2) return `${names[0]} / ${names[1]}`;
   return `${names[0]} / … / ${names[names.length - 1]}`;
}

/** One drawer result row: the type glyph, the item name (untitled falls back to a label), + its folder path. */
export function LinkPickerDrawerRow({ item, pathNames, onSelect }: { item: DrawerItemSummary; pathNames: string[]; onSelect: () => void }) {
   const { t } = useTranslation();
   // `getItemTypeIconComponent` returns a stable module-level lucide component; static-components is a false
   // positive here (same as `CardRenderer`/`InternalLinkChip`).
   const Icon = getItemTypeIconComponent(item.type);
   const name = item.name.trim() || t('Tabs.untitled');
   // The muted path breadcrumb sits on its OWN line UNDER the name, so name and path each get the row's full
   // width (no side-by-side split). Empty (a root item, or the tree not yet warm) renders name-only, no line.
   const pathLabel = formatFolderPath(pathNames);
   return (
      <Command.Item value={`item:${item.id}`} onSelect={onSelect} className={ITEM_CLASS}>
         {/* eslint-disable-next-line react-hooks/static-components */}
         <Icon />
         <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">{name}</span>
            {pathLabel && <span className="truncate text-xs text-muted-foreground">{pathLabel}</span>}
         </span>
      </Command.Item>
   );
}
