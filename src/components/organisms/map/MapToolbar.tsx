// -- React Imports --
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Layers, MapPin, Maximize, MousePointer2, Ruler, Spline, SquareDashedMousePointer } from 'lucide-react';

// -- Component Imports --
import { MapToolButton } from './MapToolButton';
import { MapToolContextSection } from './MapToolContextSection';
import { MapChromeScaleToggle } from './MapChromeScaleToggle';
import { MapMeasurementsToggle } from './MapMeasurementsToggle';
import { QuickPinPicker } from './QuickPinPicker';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Scroller } from '@/components/ui/Scroller';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapTool } from '@/lib/stores/mapStore';

/*
 * The map authoring toolbar: a single bottom-center frosted bar (board-parity), reading left-to-right. It leads
 * with the labeled Select tool, then an icon-only group of the creation tools (Pin / Region / Path / Measure -
 * their glyphs are self-evident), then the active placement tool's contextual arming section (its hint,
 * subtype/shape toggles, side stepper, and colour swatch), and finally the view cluster: fit, a live zoom
 * readout, the display toggles (chrome-scale, measurements visibility - view prefs, so they stay in View mode),
 * and Assemble (a base-map editor, so it sits with the view controls). The contextual section folds away when
 * nothing is armed and in the locked View mode. Pin remembers its last-used subtype (POI | Quick). Calibrate is
 * armed from the scale bar. Panning rides every tool (right/middle/Space-Alt drag). The bar grows to fit its
 * contents and, when they exceed the surface, scrolls horizontally inside (the wheel drives it) rather than
 * clipping. Shown only when the current node has an image (assemble swaps in its own toolbar).
 */

/** Pin's default subtype the first time it is armed. */
const DEFAULT_PIN_TOOL: MapTool = 'poi';

export function MapToolbar() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const liveZoom = useMapStore((state) => state.liveZoom);
   const editable = useMapEditable();
   const { setTool, requestFit, requestResetZoom, enterAssemble } = useMapActions();

   const pinActive = tool === 'poi' || tool === 'quick';
   // Remembers the last-used pin subtype so the Pin button re-arms it (mirrors the board's Draw button).
   const lastPinToolRef = useRef<MapTool>(DEFAULT_PIN_TOOL);
   useEffect(() => {
      if (tool === 'poi' || tool === 'quick') lastPinToolRef.current = tool;
   }, [tool]);

   // A vertical wheel over the bar scrolls it horizontally when it overflows, and never reaches the canvas
   // zoom. Native listener so it can preventDefault (React's onWheel is passive). Edge scroll arrows are
   // deferred - the scroll itself works without them.
   const scrollRef = useRef<HTMLDivElement | null>(null);
   useEffect(() => {
      const el = scrollRef.current;
      if (!el) return;
      const onWheel = (event: WheelEvent) => {
         event.stopPropagation();
         if (el.scrollWidth <= el.clientWidth) return;
         el.scrollLeft += event.deltaY;
         event.preventDefault();
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
   }, []);

   return (
      <div className="absolute bottom-5 left-1/2 z-20 flex max-w-[calc(100%-2.5rem)] -translate-x-1/2 flex-col items-center gap-1.5" data-tutorial="map-toolbar">
         {tool === 'quick' ? <QuickPinPicker /> : null}

         {/* Single bar: Select, the icon-only creation tools, the contextual arming section, then the view
             cluster. Stops the pointer so scrolling or using the bar never pans the map. The inner region is
             the only scrollable element, capped to the surface (min-w-0) with a hidden scrollbar. */}
         <div onPointerDown={(event) => event.stopPropagation()} className={cn('flex w-fit max-w-full items-center overflow-x-clip rounded-xl', MAP_FROST)}>
            <Scroller ref={scrollRef} orientation="horizontal" hideBar className="min-w-0" viewportClassName="overscroll-x-contain">
               <div className="flex w-max items-center gap-0.5 p-1.5">
                  <MapToolButton active={tool === 'select'} title={t('MapView.tool.select')} label={t('MapView.tool.select')} shortcut="V" onClick={() => setTool('select')}>
                     <MousePointer2 className="h-4 w-4" />
                  </MapToolButton>

                  {/* Authoring tools: hidden in the locked View mode (Select + the view cluster stay). */}
                  {editable ? (
                     <>
                        <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />

                        <MapToolButton active={pinActive} title={t('MapView.tool.pin')} onClick={() => setTool(lastPinToolRef.current)} dataTutorial="map-tool-poi">
                           <MapPin className="h-4 w-4" />
                        </MapToolButton>
                        <MapToolButton active={tool === 'region'} title={t('MapView.tool.region')} shortcut="R" shortcutHint={t('MapView.tool.repeatCycles')} onClick={() => setTool('region')} dataTutorial="map-tool-region">
                           <SquareDashedMousePointer className="h-4 w-4" />
                        </MapToolButton>
                        <MapToolButton active={tool === 'path'} title={t('MapView.tool.path')} shortcut="T" onClick={() => setTool('path')} dataTutorial="map-tool-path">
                           <Spline className="h-4 w-4" />
                        </MapToolButton>
                        <MapToolButton active={tool === 'measure'} title={t('MapView.tool.measure')} shortcut="M" shortcutHint={t('MapView.tool.repeatCycles')} onClick={() => setTool('measure')}>
                           <Ruler className="h-4 w-4" />
                        </MapToolButton>
                     </>
                  ) : null}

                  {/* The active placement tool's arming controls, inline off a leading divider (empty in Select
                      and in View mode, so the divider folds with it). */}
                  <MapToolContextSection />

                  {/* View cluster: fit + zoom + display toggles + Assemble (all stay in the locked View mode bar). */}
                  <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />
                  <Tooltip>
                     <TooltipTrigger asChild>
                        <button
                           type="button"
                           onClick={requestFit}
                           className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                           aria-label={t('MapView.fitToView')}
                        >
                           <Maximize className="h-4 w-4" />
                        </button>
                     </TooltipTrigger>
                     <TooltipContent>
                        {t('MapView.fitToView')}
                        <span className="ml-1.5 text-primary-foreground/60">F</span>
                     </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                     <TooltipTrigger asChild>
                        <button
                           type="button"
                           onClick={requestResetZoom}
                           className="shrink-0 rounded-sm px-1.5 py-1 text-xs tabular-nums text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                           aria-label={t('MapView.resetZoom')}
                        >
                           {Math.round(liveZoom * 100)}%
                        </button>
                     </TooltipTrigger>
                     <TooltipContent>{t('MapView.resetZoom')}</TooltipContent>
                  </Tooltip>
                  <MapChromeScaleToggle />
                  <MapMeasurementsToggle />
                  {editable ? (
                     <MapToolButton active={tool === 'assemble'} title={t('MapView.tool.assemble')} shortcut="A" onClick={() => void enterAssemble()}>
                        <Layers className="h-4 w-4" />
                     </MapToolButton>
                  ) : null}
               </div>
            </Scroller>
         </div>
      </div>
   );
}
