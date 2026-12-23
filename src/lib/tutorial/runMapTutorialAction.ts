// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapTutorialAction } from './tutorialTypes';

/**
 * Drives the map singleton for a `{type:'map'}` action. The map store is a module singleton (only the active
 * tab is resident), so this calls its actions directly - no bridge - reading state fresh at dispatch. Every
 * verb is idempotent and writes no new record; `enterRegion` resolves the live region by id (a no-op when gone).
 */
export function runMapTutorialAction(action: MapTutorialAction): void | Promise<void> {
   const map = useMapStore.getState().actions;
   switch (action.kind) {
      case 'setTool':
         map.setTool(action.tool);
         return;
      case 'setMapMode':
         return map.setMapMode(action.mode);
      case 'setRegionKind':
         map.setRegionKind(action.regionKind);
         return;
      case 'armLegendKey':
         map.armLegendKey(action.key);
         return;
      case 'requestFit':
         map.requestFit();
         return;
      case 'clearSelection':
         map.clearSelection();
         return;
      case 'closeAllPlaces':
         map.closeAllPlaces();
         return;
      case 'enterRegion': {
         const region = useMapStore.getState().regions.find((entry) => entry.id === action.regionId);
         if (region) map.enterRegion(region);
         return;
      }
      case 'goToRoot':
         // Ascend to the tab root (a no-op when already there), so a descend gate always starts from the top.
         map.goToTrailNode(0);
         return;
   }
}
