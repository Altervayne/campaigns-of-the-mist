// -- React Imports --
import { memo } from 'react';

// -- Component Imports --
import { MapPinMarker } from './MapPinMarker';
import { QuickPinMarker } from './QuickPinMarker';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';

/*
 * The pin overlay: projects the current node's pins into screen space over the world layer. POIs render as
 * teardrop markers (click selects, drag moves, double-click opens); quick stamps render as legend-styled
 * glyphs (click selects, drag moves), looked up by `legendKey` against the tree-wide legend and
 * faded when their type is filtered out. POIs additionally respond to the legend TAG filter (via the
 * `mapLocation` join): an excluded POI fades (dim mode, staying fully interactive) or is dropped (hide mode).
 * Interactive only in the select tool, so placing a POI / stamping / drawing a region never disturbs an existing pin.
 */

export const MapPinsLayer = memo(function MapPinsLayer({ viewport, interactive, editable, chromeScale, excludedPlaceIds, filterMode }: { viewport: Viewport; interactive: boolean; editable: boolean; chromeScale: number; excludedPlaceIds: ReadonlySet<string>; filterMode: 'dim' | 'hide' }) {
   const pins = useMapStore((state) => state.pins);
   const legend = useMapStore((state) => state.legend);
   const dimmedLegendKeys = useMapStore((state) => state.dimmedLegendKeys);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const { selectPin, openPoi, movePin } = useMapActions();

   return (
      <>
         {pins.map((pin) => {
            if (pin.kind === 'poi') {
               const excluded = excludedPlaceIds.has(pin.id);
               if (excluded && filterMode === 'hide') return null;
               return (
                  <MapPinMarker
                     key={pin.id}
                     poi={pin}
                     viewport={viewport}
                     selected={selectedPinId === pin.id}
                     interactive={interactive}
                     editable={editable}
                     dimmed={excluded}
                     chromeScale={chromeScale}
                     onSelect={selectPin}
                     onOpen={openPoi}
                     onMove={movePin}
                  />
               );
            }
            // A quick stamp with no backing legend type is skipped (a type delete reaps its stamps, so rare).
            const type = legend.find((entry) => entry.key === pin.legendKey);
            if (!type) return null;
            const typeDimmed = dimmedLegendKeys.includes(pin.legendKey);
            // The legend's mode governs types too: hide mode drops a filtered stamp; dim mode fades it.
            if (typeDimmed && filterMode === 'hide') return null;
            return (
               <QuickPinMarker
                  key={pin.id}
                  pin={pin}
                  type={type}
                  viewport={viewport}
                  // A stamp has no detail to read; its interactions (select, move) are authoring, so View makes it inert.
                  interactive={interactive && editable}
                  selected={selectedPinId === pin.id}
                  dimmed={typeDimmed}
                  chromeScale={chromeScale}
                  onSelect={selectPin}
                  onMove={movePin}
               />
            );
         })}
      </>
   );
});
