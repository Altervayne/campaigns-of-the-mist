// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { TabPreviewChip } from './TabPreviewChip';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Constants --
import { MAP_VISUAL } from '@/lib/constants/gameVisuals';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';

/** A map tab while it is dragged. */
export function MapTabPreview({ tab }: { tab: OpenTab }) {
   const { t } = useTranslation();
   // The map store holds only the active map; a cold tab falls back to its denormalized title.
   const liveName = useMapStore((state) => (state.activeMapId === tab.id ? state.map?.name : undefined));
   const name = liveName ?? tab.title;
   const label = name && name.trim().length > 0 ? name : t('Tabs.untitledMap');
   const MapIcon = MAP_VISUAL.Icon;

   return (
      <TabPreviewChip
         label={label}
         icon={
            <div
               aria-hidden
               className={cn('ml-2 my-1.5 flex size-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-white/25', MAP_VISUAL.gradient)}
            >
               <MapIcon className="h-4 w-4 text-white" />
            </div>
         }
      />
   );
}
