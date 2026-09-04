// -- React Imports --
import { Fragment, useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { MapPin, Trash2 } from 'lucide-react';

// -- Component Imports --
import { MapColorSwatch } from './MapColorSwatch';
import { MapPathEditControls } from './MapPathEditControls';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Geometry Imports --
import { selectionAnchorWorld } from '@/lib/maps/mapSelectionAnchor';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';
import { hasOpenFor } from '@/lib/maps/mapOpenPlaces';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';

/*
 * The floating action bar anchored to the current map selection (POI / quick pin / region / path /
 * measurement): the selection-editing controls that used to live on the bottom contextual strip. It mounts
 * as screen chrome over the surface (NOT counter-scaled - a constant on-screen size), projecting the
 * selection's world anchor with the live viewport. It sits above the object by default; a region sits BELOW
 * instead, clearing the transform gizmo + rotate knob it draws above itself. The bar edge-flips and clamps to
 * the surface rect so it never leaves view. Gated to Edit mode with a live selection, and suppressed only when
 * the SELECTED element's own detail window is open (that window owns editing) - windows for other elements leave
 * the bar visible. Dismissal is automatic - clearing the selection nulls the ids and the bar unmounts.
 */

/** Screen-px gap between the bar and the object it edits. */
const GAP = 10;
/** A POI teardrop's screen-constant height above its tip (world) anchor; the bar clears it when placed above. */
const POI_MARKER_HEIGHT = 34;
/** A quick stamp's screen-constant half-height about its (centered) anchor. */
const QUICK_MARKER_HALF = 15;
/** Extra clearance below a region for its bottom scale grips. */
const REGION_GRIP_CLEAR = 8;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function MapSelectionToolbar({ viewport, clipRect }: {
   viewport: Viewport;
   clipRect: { left: number; top: number; width: number; height: number };
}) {
   const { t } = useTranslation();
   const editable = useMapEditable();
   const openPlaces = useMapStore((state) => state.openPlaces);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const selectedRegionId = useMapStore((state) => state.selectedRegionId);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const selectedMeasurementId = useMapStore((state) => state.selectedMeasurementId);
   const pins = useMapStore((state) => state.pins);
   const regions = useMapStore((state) => state.regions);
   const paths = useMapStore((state) => state.map?.paths);
   const measurements = useMapStore((state) => state.map?.measurements);
   const { deleteSelection, promoteQuickPin } = useMapActions();

   // The bar is projected as constant-size chrome, so its own on-screen size drives centring + clamp: measure
   // it live (re-measured when the content changes with the selection kind).
   const [barSize, setBarSize] = useState({ width: 0, height: 0 });
   const observerRef = useRef<ResizeObserver | null>(null);
   const setBarRef = useCallback((node: HTMLDivElement | null) => {
      observerRef.current?.disconnect();
      if (!node) return;
      const measure = () => {
         const rect = node.getBoundingClientRect();
         setBarSize({ width: rect.width, height: rect.height });
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      observerRef.current = observer;
   }, []);

   const selectedPin = selectedPinId ? pins.find((pin) => pin.id === selectedPinId) ?? null : null;
   const selectedRegion = selectedRegionId ? regions.find((region) => region.id === selectedRegionId) ?? null : null;
   const selectedPath = selectedPathId ? paths?.find((path) => path.id === selectedPathId) ?? null : null;
   const selectedMeasurement = selectedMeasurementId ? measurements?.find((measurement) => measurement.id === selectedMeasurementId) ?? null : null;
   const anchor = selectionAnchorWorld({ pin: selectedPin, region: selectedRegion, path: selectedPath, measurement: selectedMeasurement });

   if (!editable) return null; // locked View mode shows no authoring bar
   // Suppress only when the SELECTED element's own window is open (it owns the editing); windows for OTHER
   // elements leave this bar visible.
   const openForSelected =
      (!!selectedPinId && hasOpenFor(openPlaces, 'poi', selectedPinId)) ||
      (!!selectedRegionId && hasOpenFor(openPlaces, 'region', selectedRegionId));
   if (openForSelected) return null;
   if (!anchor) return null;

   const { kind, aabb } = anchor;
   const { zoom } = viewport;
   const anchorScreenX = viewport.x + (aabb.x + aabb.width / 2) * zoom;
   const topScreenY = viewport.y + aabb.y * zoom;
   const bottomScreenY = viewport.y + (aabb.y + aabb.height) * zoom;

   // A pin's marker is screen-constant, so its clearance is a fixed screen amount (not a world radius): a POI
   // teardrop rises above its tip; a quick stamp is centered on its point.
   const aboveClear = GAP + (kind === 'poi' ? POI_MARKER_HEIGHT : kind === 'quick' ? QUICK_MARKER_HALF : 0);
   const belowClear = GAP + (kind === 'quick' ? QUICK_MARKER_HALF : kind === 'region' ? REGION_GRIP_CLEAR : 0);

   // A region defaults BELOW its box (its gizmo + rotate knob draw above); every other kind defaults ABOVE.
   const preferBelow = kind === 'region';
   let placedAbove = !preferBelow;
   let top = placedAbove ? topScreenY - aboveClear - barSize.height : bottomScreenY + belowClear;
   let left = anchorScreenX - barSize.width / 2;

   // Clamp + edge-flip in screen px, no-op until the surface rect is measured (avoids a first-frame jump).
   if (clipRect.width > 0 && clipRect.height > 0) {
      if (placedAbove && top < 8) {
         placedAbove = false;
         top = bottomScreenY + belowClear;
      } else if (!placedAbove && top + barSize.height > clipRect.height - 8) {
         placedAbove = true;
         top = topScreenY - aboveClear - barSize.height;
      }
      left = clamp(left, 8, Math.max(8, clipRect.width - barSize.width - 8));
      top = clamp(top, 8, Math.max(8, clipRect.height - barSize.height - 8));
   }

   const sections: ReactNode[] = [];
   if (kind !== 'quick') sections.push(<MapColorSwatch key="swatch" />); // a quick stamp draws its colour from the legend
   if (kind === 'path' && selectedPath) sections.push(<MapPathEditControls key="path" path={selectedPath} />);
   // A quick stamp can graduate into a full POI (its own name/target/description); POIs and other kinds don't.
   if (kind === 'quick' && selectedPinId) {
      const stampId = selectedPinId;
      sections.push(
         <Tooltip key="promote">
            <TooltipTrigger asChild>
               <button
                  type="button"
                  onClick={() => void promoteQuickPin(stampId)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={t('MapView.quickPin.promote')}
               >
                  <MapPin className="h-4 w-4" />
               </button>
            </TooltipTrigger>
            <TooltipContent>{t('MapView.quickPin.promote')}</TooltipContent>
         </Tooltip>,
      );
   }
   sections.push(
      <Tooltip key="delete">
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={() => void deleteSelection()}
               className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
               aria-label={t('MapView.tool.deleteSelection')}
            >
               <Trash2 className="h-4 w-4" />
            </button>
         </TooltipTrigger>
         <TooltipContent>{t('MapView.tool.deleteSelection')}</TooltipContent>
      </Tooltip>,
   );

   return (
      <div
         ref={setBarRef}
         className={cn('absolute z-30 flex items-center gap-1.5 rounded-lg px-2 py-1.5', MAP_FROST)}
         style={{ left, top, visibility: barSize.width === 0 ? 'hidden' : undefined }}
         // Portal pointer-bubble guard: a press inside never reaches the surface's clear-selection handler.
         onPointerDown={(event) => event.stopPropagation()}
      >
         {sections.map((section, index) => (
            <Fragment key={index}>
               {index > 0 ? <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden /> : null}
               {section}
            </Fragment>
         ))}
      </div>
   );
}
