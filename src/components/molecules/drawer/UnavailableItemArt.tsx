// -- Icon Imports --
import { File, FileType, Map as MapIcon } from 'lucide-react';

// -- Component Imports --
import { DrawerItemNote } from '@/components/molecules/drawer/DrawerItemNote';

// -- Utils Imports --
import { recordUnavailableReason } from '@/lib/drawer/unavailableReason';

// -- Type Imports --
import type { DrawerItem } from '@/lib/types/drawer';

/**
 * The preview of an item with nothing to draw: its icon and its line over the whole stage. It positions
 * itself against the stage, so the line keeps its size however small the card is.
 */
export function UnavailableItemArt({ item }: { item: DrawerItem }) {
   const reason = recordUnavailableReason(item);
   const Icon = reason === 'maps' ? MapIcon : reason === 'pdfs' ? FileType : File;

   return (
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-fog p-4 text-center text-foreground">
         <Icon className="h-8 w-8 opacity-60" aria-hidden />
         <DrawerItemNote itemId={item.id} type={item.type} className="text-foreground" />
      </div>
   );
}
