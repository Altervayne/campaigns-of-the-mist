// -- React Imports --
import { memo } from 'react';

// -- Component Imports --
import { MapPinMarker } from './MapPinMarker';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPoi } from '@/lib/types/map';

/*
 * The pin overlay: projects the current node's POIs into screen space over the world layer. Only `poi` pins
 * render today (quick pins are reserved for B5b). Interactive only while the pan tool is active, so placing
 * a POI / drawing a region never selects an existing pin.
 */

export const MapPinsLayer = memo(function MapPinsLayer({ viewport, interactive }: { viewport: Viewport; interactive: boolean }) {
   const pins = useMapStore((state) => state.pins);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const { selectPin, openPoi, movePin } = useMapActions();

   return (
      <>
         {pins.map((pin) =>
            pin.kind === 'poi' ? (
               <MapPinMarker
                  key={pin.id}
                  poi={pin as MapPoi}
                  viewport={viewport}
                  selected={selectedPinId === pin.id}
                  interactive={interactive}
                  onSelect={selectPin}
                  onOpen={openPoi}
                  onMove={movePin}
               />
            ) : null,
         )}
      </>
   );
});
