// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Hand, SquareDashedMousePointer } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The map authoring toolbar: a minimal segmented control to switch between panning and drawing a region.
 * Top-left, theme-tokened. Shown only once the current node has an image (there is nothing to author on an
 * empty node). The region tool arms a drag-to-draw on the surface; drawing a rectangle creates a child area.
 */

export function MapToolbar() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const { setTool } = useMapActions();

   const buttonClass = (active: boolean) =>
      cn(
         'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
         active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
      );

   return (
      <div className="absolute left-4 top-3 z-20 flex items-center gap-1 rounded-lg border border-border bg-card/90 p-1 shadow-sm backdrop-blur-sm">
         <button type="button" onClick={() => setTool('pan')} className={buttonClass(tool === 'pan')} aria-pressed={tool === 'pan'}>
            <Hand className="h-4 w-4" />
            {t('MapView.tool.pan')}
         </button>
         <button type="button" onClick={() => setTool('region')} className={buttonClass(tool === 'region')} aria-pressed={tool === 'region'}>
            <SquareDashedMousePointer className="h-4 w-4" />
            {t('MapView.tool.region')}
         </button>
      </div>
   );
}
