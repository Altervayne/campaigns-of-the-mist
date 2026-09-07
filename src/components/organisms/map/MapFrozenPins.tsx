// -- Component Imports --
import { MapPinMarker } from './MapPinMarker';
import { QuickPinMarker } from './QuickPinMarker';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapPin, QuickPinType } from '@/lib/types/map';

/*
 * The frozen pin overlay for the level cross-fade cover: a static, inert redraw of the outgoing node's pins
 * over the frozen base, so a descent/ascent dissolves a full markup frame instead of a base-only one. It takes
 * everything by prop (never reads the store, so it can't adopt the incoming node's pins) and renders every
 * marker non-interactive at full strength. A quick stamp with no backing legend type is skipped, mirroring the
 * live layer.
 */

const noop = () => {};

export function MapFrozenPins({ pins, legend, viewport, chromeScale }: { pins: MapPin[]; legend: QuickPinType[]; viewport: Viewport; chromeScale: number }) {
   return (
      <>
         {pins.map((pin) => {
            if (pin.kind === 'poi') {
               return (
                  <MapPinMarker
                     key={pin.id}
                     poi={pin}
                     viewport={viewport}
                     selected={false}
                     interactive={false}
                     editable={false}
                     dimmed={false}
                     chromeScale={chromeScale}
                     onSelect={noop}
                     onOpen={noop}
                     onMove={noop}
                  />
               );
            }
            const type = legend.find((entry) => entry.key === pin.legendKey);
            if (!type) return null;
            return (
               <QuickPinMarker
                  key={pin.id}
                  pin={pin}
                  type={type}
                  viewport={viewport}
                  interactive={false}
                  selected={false}
                  dimmed={false}
                  chromeScale={chromeScale}
                  onSelect={noop}
                  onMove={noop}
               />
            );
         })}
      </>
   );
}
