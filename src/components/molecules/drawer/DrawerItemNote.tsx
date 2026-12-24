// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Hook Imports --
import { useItemNote } from '@/hooks/drawer/useItemNote';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { GeneralItemType } from '@/lib/types/drawer';

/**
 * One muted line saying why an item does not open the usual way: a file kept as is, or one missing its file,
 * or an item this version cannot open. Nothing for any other item.
 */
export function DrawerItemNote({ itemId, type, className }: { itemId: string; type: GeneralItemType; className?: string }) {
   const { t } = useTranslation();
   const { lineKey } = useItemNote(itemId, type);
   if (!lineKey && type !== 'KEPT_FILE') return null;

   return <p className={cn('min-h-4 text-xs text-muted-foreground', className)}>{lineKey && t(lineKey)}</p>;
}
