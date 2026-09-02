// -- React Imports --
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Layers, MapPin, Maximize, MousePointer2, Ruler, Spline, SquareDashedMousePointer, Trash2 } from 'lucide-react';

// -- Component Imports --
import { MapToolButton } from './MapToolButton';
import { MapToolSubStrip } from './MapToolSubStrip';
import { MapColorSwatch } from './MapColorSwatch';
import { QuickPinPicker } from './QuickPinPicker';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapTool } from '@/lib/stores/mapStore';

/*
 * The map authoring toolbar: a bottom-center frosted column (board-parity). The main bar carries the labeled
 * top-level tools (Select / Pin / Region / Path / Measure / Assemble), then inline (contextual) the colour swatch and delete,
 * then the view cluster (fit + a live zoom readout). The swatch shows only where a colour applies (a placement
 * tool, or a colour-bearing selection); delete only with a selection. The sub-strip above holds the active
 * tool's hint + its subtype/shape toggles, and vanishes when there is neither (so nothing floats over plain
 * select). Pin remembers its last-used subtype (POI | Quick). Calibrate is not on the bar - the scale bar arms
 * it. Panning rides every tool (right/middle/Space-Alt drag). The quick picker floats atop the column while the
 * quick subtype is armed. Shown only when the current node has an image (assemble swaps in its own toolbar).
 */

/** Pin's default subtype the first time it is armed. */
const DEFAULT_PIN_TOOL: MapTool = 'poi';

export function MapToolbar() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const liveZoom = useMapStore((state) => state.liveZoom);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const selectedRegionId = useMapStore((state) => state.selectedRegionId);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const selectedMeasurementId = useMapStore((state) => state.selectedMeasurementId);
   const pins = useMapStore((state) => state.pins);
   const regions = useMapStore((state) => state.regions);
   const paths = useMapStore((state) => state.map?.paths);
   const measurements = useMapStore((state) => state.map?.measurements);
   const { setTool, requestFit, enterAssemble, deleteSelection } = useMapActions();

   const pinActive = tool === 'poi' || tool === 'quick';
   // Remembers the last-used pin subtype so the Pin button re-arms it (mirrors the board's Draw button).
   const lastPinToolRef = useRef<MapTool>(DEFAULT_PIN_TOOL);
   useEffect(() => {
      if (tool === 'poi' || tool === 'quick') lastPinToolRef.current = tool;
   }, [tool]);

   // The swatch is meaningful only where a colour applies: arming a placement tool, or a colour-bearing
   // selection (a POI, region, path, or measurement - a quick stamp draws its colour from the legend, so the
   // swatch can't touch it).
   const hasSelection = selectedPinId !== null || selectedRegionId !== null || selectedPathId !== null || selectedMeasurementId !== null;
   const selectionColorable =
      (selectedRegionId !== null && regions.some((region) => region.id === selectedRegionId)) ||
      (selectedPinId !== null && pins.some((pin) => pin.id === selectedPinId && pin.kind === 'poi')) ||
      (selectedPathId !== null && !!paths?.some((path) => path.id === selectedPathId)) ||
      (selectedMeasurementId !== null && !!measurements?.some((measurement) => measurement.id === selectedMeasurementId));
   const showSwatch = tool === 'poi' || tool === 'region' || (tool === 'select' && selectionColorable);
   const showDelete = tool === 'select' && hasSelection;

   return (
      <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
         {tool === 'quick' ? <QuickPinPicker /> : null}
         <MapToolSubStrip />

         {/* Main bar: labeled top-level tools, a divider, then the view cluster. */}
         <div className={cn('flex items-center gap-0.5 rounded-xl p-1.5', MAP_FROST)}>
            <MapToolButton active={tool === 'select'} title={t('MapView.tool.select')} label={t('MapView.tool.select')} onClick={() => setTool('select')}>
               <MousePointer2 className="h-4 w-4" />
            </MapToolButton>
            <MapToolButton active={pinActive} title={t('MapView.tool.pin')} label={t('MapView.tool.pin')} onClick={() => setTool(lastPinToolRef.current)}>
               <MapPin className="h-4 w-4" />
            </MapToolButton>
            <MapToolButton active={tool === 'region'} title={t('MapView.tool.region')} label={t('MapView.tool.region')} onClick={() => setTool('region')}>
               <SquareDashedMousePointer className="h-4 w-4" />
            </MapToolButton>
            <MapToolButton active={tool === 'path'} title={t('MapView.tool.path')} label={t('MapView.tool.path')} onClick={() => setTool('path')}>
               <Spline className="h-4 w-4" />
            </MapToolButton>
            <MapToolButton active={tool === 'measure'} title={t('MapView.tool.measure')} label={t('MapView.tool.measure')} onClick={() => setTool('measure')}>
               <Ruler className="h-4 w-4" />
            </MapToolButton>
            <MapToolButton active={tool === 'assemble'} title={t('MapView.tool.assemble')} label={t('MapView.tool.assemble')} onClick={() => void enterAssemble()}>
               <Layers className="h-4 w-4" />
            </MapToolButton>

            {/* Colour + delete: inline, contextual to the active tool / selection. */}
            {showSwatch || showDelete ? (
               <>
                  <span className="mx-1 h-5 w-px bg-border" aria-hidden />
                  {showSwatch ? <MapColorSwatch /> : null}
                  {showDelete ? (
                     <button
                        type="button"
                        onClick={() => void deleteSelection()}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        title={t('MapView.tool.deleteSelection')}
                        aria-label={t('MapView.tool.deleteSelection')}
                     >
                        <Trash2 className="h-4 w-4" />
                     </button>
                  ) : null}
               </>
            ) : null}

            {/* View cluster */}
            <span className="mx-1 h-5 w-px bg-border" aria-hidden />
            <button
               type="button"
               onClick={requestFit}
               className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
               title={t('MapView.fitToView')}
               aria-label={t('MapView.fitToView')}
            >
               <Maximize className="h-4 w-4" />
            </button>
            <span className="px-1.5 text-xs tabular-nums text-muted-foreground">{Math.round(liveZoom * 100)}%</span>
         </div>
      </div>
   );
}
