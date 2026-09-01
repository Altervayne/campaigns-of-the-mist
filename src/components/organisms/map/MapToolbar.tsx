// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Circle, Hand, MapPin, Square, SquareDashedMousePointer, Stamp } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The map authoring toolbar: a minimal segmented control to switch between panning and drawing a region,
 * plus a rect | ellipse shape choice that appears once the region tool is armed. Top-left, theme-tokened.
 * Shown only when the current node has an image (nothing to author on an empty node). The region tool arms
 * a drag-to-draw; the drawn bbox becomes the chosen primitive.
 */

export function MapToolbar() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const regionKind = useMapStore((state) => state.regionKind);
   const { setTool, setRegionKind } = useMapActions();

   const buttonClass = (active: boolean) =>
      cn(
         'flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
         active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
      );

   const shapeClass = (active: boolean) =>
      cn(
         'flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
         <button type="button" onClick={() => setTool('poi')} className={buttonClass(tool === 'poi')} aria-pressed={tool === 'poi'}>
            <MapPin className="h-4 w-4" />
            {t('MapView.tool.poi')}
         </button>
         <button type="button" onClick={() => setTool('quick')} className={buttonClass(tool === 'quick')} aria-pressed={tool === 'quick'}>
            <Stamp className="h-4 w-4" />
            {t('MapView.tool.quick')}
         </button>

         {tool === 'region' ? (
            <>
               <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
               <button type="button" onClick={() => setRegionKind('rect')} className={shapeClass(regionKind === 'rect')} aria-pressed={regionKind === 'rect'} title={t('MapView.tool.shapeRect')} aria-label={t('MapView.tool.shapeRect')}>
                  <Square className="h-4 w-4" />
               </button>
               <button type="button" onClick={() => setRegionKind('ellipse')} className={shapeClass(regionKind === 'ellipse')} aria-pressed={regionKind === 'ellipse'} title={t('MapView.tool.shapeEllipse')} aria-label={t('MapView.tool.shapeEllipse')}>
                  <Circle className="h-4 w-4" />
               </button>
            </>
         ) : null}
      </div>
   );
}
