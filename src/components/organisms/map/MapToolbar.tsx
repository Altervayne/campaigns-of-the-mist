// -- React Imports --
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Layers, MapPin, Maximize, MousePointer2, Ruler, Spline, SquareDashedMousePointer } from 'lucide-react';

// -- Component Imports --
import { MapToolButton } from './MapToolButton';
import { MapToolSubStrip } from './MapToolSubStrip';
import { MapChromeScaleToggle } from './MapChromeScaleToggle';
import { MapMeasurementsToggle } from './MapMeasurementsToggle';
import { QuickPinPicker } from './QuickPinPicker';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapTool } from '@/lib/stores/mapStore';

/*
 * The map authoring toolbar: a bottom-center frosted column (board-parity). The main bar leads with the labeled
 * Select tool, then an icon-only group of the creation tools (Pin / Region / Path / Measure - their glyphs are
 * self-evident, and clicking one opens the detail sub-bar), then the view cluster on the right: fit, a live zoom
 * readout, the display toggles (chrome-scale, measurements visibility - view prefs, so they stay in View mode),
 * and Assemble (a base-map editor, so it sits with the view controls). All per-tool details - the hint,
 * subtype/shape toggles, the colour swatch, delete, and the path/measurement editors - live in the sub-bar above,
 * which vanishes when there is nothing to show. Pin remembers its last-used subtype (POI | Quick). Calibrate is
 * armed from the scale bar. Panning rides every tool (right/middle/Space-Alt drag). Shown only when the current
 * node has an image (assemble swaps in its own toolbar).
 */

/** Pin's default subtype the first time it is armed. */
const DEFAULT_PIN_TOOL: MapTool = 'poi';

export function MapToolbar() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const liveZoom = useMapStore((state) => state.liveZoom);
   const editable = useMapEditable();
   const { setTool, requestFit, enterAssemble } = useMapActions();

   const pinActive = tool === 'poi' || tool === 'quick';
   // Remembers the last-used pin subtype so the Pin button re-arms it (mirrors the board's Draw button).
   const lastPinToolRef = useRef<MapTool>(DEFAULT_PIN_TOOL);
   useEffect(() => {
      if (tool === 'poi' || tool === 'quick') lastPinToolRef.current = tool;
   }, [tool]);

   return (
      <div className="absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
         {tool === 'quick' ? <QuickPinPicker /> : null}
         <MapToolSubStrip />

         {/* Main bar: Select, a divider, the icon-only creation tools, a divider, then the view cluster. */}
         <div className={cn('flex items-center gap-0.5 rounded-xl p-1.5', MAP_FROST)}>
            <MapToolButton active={tool === 'select'} title={t('MapView.tool.select')} label={t('MapView.tool.select')} onClick={() => setTool('select')}>
               <MousePointer2 className="h-4 w-4" />
            </MapToolButton>

            {/* Authoring tools: hidden in the locked View mode (Select + the view cluster stay). */}
            {editable ? (
               <>
                  <span className="mx-1 h-5 w-px bg-border" aria-hidden />

                  <MapToolButton active={pinActive} title={t('MapView.tool.pin')} onClick={() => setTool(lastPinToolRef.current)}>
                     <MapPin className="h-4 w-4" />
                  </MapToolButton>
                  <MapToolButton active={tool === 'region'} title={t('MapView.tool.region')} onClick={() => setTool('region')}>
                     <SquareDashedMousePointer className="h-4 w-4" />
                  </MapToolButton>
                  <MapToolButton active={tool === 'path'} title={t('MapView.tool.path')} onClick={() => setTool('path')}>
                     <Spline className="h-4 w-4" />
                  </MapToolButton>
                  <MapToolButton active={tool === 'measure'} title={t('MapView.tool.measure')} onClick={() => setTool('measure')}>
                     <Ruler className="h-4 w-4" />
                  </MapToolButton>
               </>
            ) : null}

            {/* View cluster: fit + zoom + display toggles + Assemble (all stay in the locked View mode bar). */}
            <span className="mx-1 h-5 w-px bg-border" aria-hidden />
            <Tooltip>
               <TooltipTrigger asChild>
                  <button
                     type="button"
                     onClick={requestFit}
                     className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                     aria-label={t('MapView.fitToView')}
                  >
                     <Maximize className="h-4 w-4" />
                  </button>
               </TooltipTrigger>
               <TooltipContent>{t('MapView.fitToView')}</TooltipContent>
            </Tooltip>
            <span className="px-1.5 text-xs tabular-nums text-muted-foreground">{Math.round(liveZoom * 100)}%</span>
            <MapChromeScaleToggle />
            <MapMeasurementsToggle />
            {editable ? (
               <MapToolButton active={tool === 'assemble'} title={t('MapView.tool.assemble')} onClick={() => void enterAssemble()}>
                  <Layers className="h-4 w-4" />
               </MapToolButton>
            ) : null}
         </div>
      </div>
   );
}
