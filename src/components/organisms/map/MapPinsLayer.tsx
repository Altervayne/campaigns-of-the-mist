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
 * teardrop markers (select/drag/open); quick stamps render as legend-styled glyphs (drag/delete), looked up
 * by `legendKey` against the tree-wide legend and faded when their type is filtered out. Interactive only
 * while the pan tool is active, so placing a POI / stamping / drawing a region never disturbs an existing pin.
 */

export const MapPinsLayer = memo(function MapPinsLayer({ viewport, interactive, selecting }: { viewport: Viewport; interactive: boolean; selecting: boolean }) {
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
                     selecting={selecting}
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
                  interactive={interactive}
                  selecting={selecting}
                  selected={selectedPinId === pin.id}
                  dimmed={dimmedLegendKeys.includes(pin.legendKey)}
                  onSelect={selectPin}
                  onMove={movePin}
                  onDelete={(id) => void deletePin(id)}
               />
            );
         })}
      </>
   );
});
