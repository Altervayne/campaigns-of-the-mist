// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { ColorPickerPopover } from '@/components/molecules/color/ColorPickerPopover';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { readRecentColors, pushRecentColor } from '@/lib/recentColors';
import { MAP_COLOR_PALETTE } from './mapPalette';
import { MAP_ACCENT_HEX } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapPoi } from '@/lib/types/map';

/*
 * The toolbar's active-colour swatch: a small colour button opening the shared picker (the toolbar decides
 * when to show it - a placement tool, or a colour-bearing selection). With a selection it REFLECTS and RECOLOURS
 * that element (a POI, region, or path) without opening its detail window; with no selection it reflects `activeColor`.
 * A commit always arms `activeColor` too, so new placements adopt the picked colour. Recolour happens only on
 * COMMIT (drag release / swatch / hex), never per-mousemove, so the map never repaints mid-drag. The swatch ALWAYS
 * shows a concrete colour - the map accent when nothing is set - never an empty square, and there is no "no colour".
 */

export function MapColorSwatch() {
   const { t } = useTranslation();
   const activeColor = useMapStore((state) => state.activeColor);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const selectedRegionId = useMapStore((state) => state.selectedRegionId);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const selectedMeasurementId = useMapStore((state) => state.selectedMeasurementId);
   const pins = useMapStore((state) => state.pins);
   const regions = useMapStore((state) => state.regions);
   const paths = useMapStore((state) => state.map?.paths);
   const measurements = useMapStore((state) => state.map?.measurements);
   const { setActiveColor, updatePoi, updateRegionDetail, updatePath, updateMeasurement } = useMapActions();

   const [open, setOpen] = useState(false);
   const [pendingColor, setPendingColor] = useState<string | undefined>(undefined);

   const selectedPoi = selectedPinId ? (pins.find((pin) => pin.id === selectedPinId && pin.kind === 'poi') as MapPoi | undefined) : undefined;
   const selectedRegion = selectedRegionId ? regions.find((region) => region.id === selectedRegionId) : undefined;
   const selectedPath = selectedPathId ? paths?.find((path) => path.id === selectedPathId) : undefined;
   const selectedMeasurement = selectedMeasurementId ? measurements?.find((measurement) => measurement.id === selectedMeasurementId) : undefined;
   // The swatch reflects the selection's colour when one is selected, else the armed active colour. When nothing
   // is set, it shows the map accent - a concrete, always-visible default. Never a chrome token (those blend into
   // the frosted bar) and never empty; `||` catches undefined AND the empty string.
   const reflected = selectedPoi ? selectedPoi.color : selectedRegion ? selectedRegion.color : selectedPath ? selectedPath.color : selectedMeasurement ? selectedMeasurement.color : activeColor;

   const commitColor = (color: string | undefined) => {
      setPendingColor(color);
      if (selectedPoi) void updatePoi(selectedPoi.id, { color });
      else if (selectedRegion) void updateRegionDetail(selectedRegion.id, { color });
      else if (selectedPath) void updatePath(selectedPath.id, { color });
      else if (selectedMeasurement) void updateMeasurement(selectedMeasurement.id, { color });
      setActiveColor(color);
      if (color && !(MAP_COLOR_PALETTE as readonly string[]).includes(color)) pushRecentColor(color);
   };

   // The swatch is both the tooltip target and the popover trigger: Popover (outer) wraps Tooltip (inner) wraps
   // the button, so both Radix triggers compose onto the same element via asChild.
   return (
      <Tooltip>
         <ColorPickerPopover
            open={open}
            onOpenChange={(next) => { if (next) setPendingColor(reflected); setOpen(next); }}
            activeColor={reflected}
            palette={MAP_COLOR_PALETTE}
            recent={readRecentColors()}
            recentLabel={t('BoardView.recentColors')}
            onApply={(color) => setPendingColor(color)}
            onCommit={commitColor}
            trigger={
               <TooltipTrigger asChild>
                  <button
                     type="button"
                     aria-label={t('MapView.activeColor.label')}
                     className="h-7 w-7 shrink-0 rounded-md border border-border transition-colors hover:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                     style={{ backgroundColor: (open ? pendingColor : reflected) || MAP_ACCENT_HEX }}
                  />
               </TooltipTrigger>
            }
         />
         <TooltipContent>{t('MapView.activeColor.label')}</TooltipContent>
      </Tooltip>
   );
}
