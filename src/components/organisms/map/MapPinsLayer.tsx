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
 * glyphs (click selects, drag moves, hover-delete), looked up by `legendKey` against the tree-wide legend and
 * faded when their type is filtered out. Interactive only in the select tool, so placing a POI / stamping /
 * drawing a region never disturbs an existing pin.
 */

export const MapPinsLayer = memo(function MapPinsLayer({ viewport, interactive, editable, chromeScale }: { viewport: Viewport; interactive: boolean; editable: boolean; chromeScale: number }) {
   const pins = useMapStore((state) => state.pins);
   const legend = useMapStore((state) => state.legend);
   const dimmedLegendKeys = useMapStore((state) => state.dimmedLegendKeys);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const { selectPin, openPoi, movePin, deletePin } = useMapActions();

   return (
      <>
         {pins.map((pin) => {
            if (pin.kind === 'poi') {
               return (
                  <MapPinMarker
                     key={pin.id}
                     poi={pin}
                     viewport={viewport}
                     selected={selectedPinId === pin.id}
                     interactive={interactive}
                     editable={editable}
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
            return (
               <QuickPinMarker
                  key={pin.id}
                  pin={pin}
                  type={type}
                  viewport={viewport}
                  // A stamp has no detail to read; its only interaction (select-to-delete) is authoring, so View makes it inert.
                  interactive={interactive && editable}
                  selected={selectedPinId === pin.id}
                  dimmed={dimmedLegendKeys.includes(pin.legendKey)}
                  chromeScale={chromeScale}
                  onSelect={selectPin}
                  onMove={movePin}
                  onDelete={(id) => void deletePin(id)}
               />
            );
         })}
      </>
   );
});
