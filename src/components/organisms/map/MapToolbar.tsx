// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Circle, Hand, MapPin, Maximize, MousePointer2, Square, SquareDashedMousePointer, Stamp, Trash2 } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The map authoring toolbar: a bottom-center icon-only segmented frosted bar (board-parity). A tool group
 * (pan / POI / quick-pin / region) with the rect | ellipse shape sub-toggle appearing contextually once the
 * region tool is armed, a divider, then the view cluster (fit + a live zoom readout). Icon-only 28x28
 * segments; labels ride tooltips. Shown only when the current node has an image. Theme-tokened; the divider
 * leaves room for the deferred tool groups (path / scale / assemble / draw) without faking dead buttons.
 */

export function MapToolbar() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const regionKind = useMapStore((state) => state.regionKind);
   const liveZoom = useMapStore((state) => state.liveZoom);
   const hasSelection = useMapStore((state) => state.selectedPinId !== null || state.selectedRegionId !== null);
   const { setTool, setRegionKind, requestFit, deleteSelection } = useMapActions();

   const seg = (active: boolean) =>
      cn(
         'flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
         active ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
      );

   return (
      <div className={cn('absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-xl p-1.5', MAP_FROST)}>
         {/* Tool group */}
         <button type="button" onClick={() => setTool('pan')} className={seg(tool === 'pan')} aria-pressed={tool === 'pan'} title={t('MapView.tool.pan')} aria-label={t('MapView.tool.pan')}>
            <Hand className="h-4 w-4" />
         </button>
         <button type="button" onClick={() => setTool('select')} className={seg(tool === 'select')} aria-pressed={tool === 'select'} title={t('MapView.tool.select')} aria-label={t('MapView.tool.select')}>
            <MousePointer2 className="h-4 w-4" />
         </button>
         <button type="button" onClick={() => setTool('poi')} className={seg(tool === 'poi')} aria-pressed={tool === 'poi'} title={t('MapView.tool.poi')} aria-label={t('MapView.tool.poi')}>
            <MapPin className="h-4 w-4" />
         </button>
         <button type="button" onClick={() => setTool('quick')} className={seg(tool === 'quick')} aria-pressed={tool === 'quick'} title={t('MapView.tool.quick')} aria-label={t('MapView.tool.quick')}>
            <Stamp className="h-4 w-4" />
         </button>
         <button type="button" onClick={() => setTool('region')} className={seg(tool === 'region')} aria-pressed={tool === 'region'} title={t('MapView.tool.region')} aria-label={t('MapView.tool.region')}>
            <SquareDashedMousePointer className="h-4 w-4" />
         </button>

         {/* Delete (contextual): armed only while the select tool holds a selection. */}
         {tool === 'select' ? (
            <>
               <span className="mx-1 h-5 w-px bg-border" aria-hidden />
               <button
                  type="button"
                  onClick={() => void deleteSelection()}
                  disabled={!hasSelection}
                  className={cn(seg(false), 'hover:text-destructive disabled:pointer-events-none disabled:opacity-40')}
                  title={t('MapView.tool.deleteSelection')}
                  aria-label={t('MapView.tool.deleteSelection')}
               >
                  <Trash2 className="h-4 w-4" />
               </button>
            </>
         ) : null}

         {/* Region shape sub-toggle (contextual). */}
         {tool === 'region' ? (
            <>
               <span className="mx-1 h-5 w-px bg-border" aria-hidden />
               <button type="button" onClick={() => setRegionKind('rect')} className={seg(regionKind === 'rect')} aria-pressed={regionKind === 'rect'} title={t('MapView.tool.shapeRect')} aria-label={t('MapView.tool.shapeRect')}>
                  <Square className="h-4 w-4" />
               </button>
               <button type="button" onClick={() => setRegionKind('ellipse')} className={seg(regionKind === 'ellipse')} aria-pressed={regionKind === 'ellipse'} title={t('MapView.tool.shapeEllipse')} aria-label={t('MapView.tool.shapeEllipse')}>
                  <Circle className="h-4 w-4" />
               </button>
            </>
         ) : null}

         {/* View cluster */}
         <span className="mx-1 h-5 w-px bg-border" aria-hidden />
         <button type="button" onClick={requestFit} className={seg(false)} title={t('MapView.fitToView')} aria-label={t('MapView.fitToView')}>
            <Maximize className="h-4 w-4" />
         </button>
         <span className="px-1.5 text-xs tabular-nums text-muted-foreground">{Math.round(liveZoom * 100)}%</span>
      </div>
   );
}
