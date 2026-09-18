// -- Icon Imports --
import { Map as MapIcon } from 'lucide-react';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Local Imports --
import { DEMO_MAP_POI_BASELINE, DEMO_MAP_REGION_BASELINE } from '../demo/demoMap';
import { DEMO_MAP_CHILD_ID, DEMO_MAP_REGION_ID } from '../demo/demoSentinels';

// -- Type Imports --
import type { TutorialDefinition } from '../tutorialTypes';

/**
 * The Maps tour: a hands-on run over a demo map tree. It opens on the canvas, walks the toolbar and the
 * View/Edit gate, then three real authoring actions on the throwaway demo - draw a region, place a POI,
 * descend into a submap - with quick-pins, routes, the scale bar, and the tag-filterable legend narrated
 * around them. The map store is a module singleton (only the active tab is resident), so every mode/tool
 * switch is DRIVEN through the `{type:'map'}` bridge; the region/POI gates land on the RESULT (a region or
 * POI added to the displayed node), and the descent gate on the displayed node id becoming the child. Each
 * `onArrive` idempotently re-establishes its step's mode/tool (and, for the descent beats, the root) so
 * back-navigation restores it. The full-canvas working beats run `scrim:'none'` + `anchor-only` so the map
 * stays live under the user's hands; the toolbar/panel beats keep the dim. `needsDemo:'map'` seeds the
 * isolated map tree.
 */

/** Regions on the displayed (root) node, read fresh for the draw gate. */
function displayedRegionCount(): number {
   return useMapStore.getState().regions.length;
}

/** POIs on the displayed (root) node, read fresh for the place gate. */
function displayedPoiCount(): number {
   return useMapStore.getState().pins.filter((pin) => pin.kind === 'poi').length;
}

/** Whether the displayed node is the demo submap (the descent landed), read fresh for the descend gate. */
function inDemoSubmap(): boolean {
   return useMapStore.getState().nav.currentNodeId === DEMO_MAP_CHILD_ID;
}

export const DESKTOP_MAPS_TUTORIAL: TutorialDefinition = {
   id: 'desktop.maps',
   platform: 'desktop',
   system: 'maps',
   titleKey: 'Common.theMap',
   teachKey: 'TutorialsDialog.tutorials.maps.teach',
   icon: MapIcon,
   needsDemo: 'map',
   steps: [
      {
         id: 'welcome',
         titleKey: 'Common.theMap',
         bodyKey: 'Tutorial.maps.welcome_body',
         placement: 'center',
         advance: { on: 'next-click' },
      },
      {
         // A lit look at the whole surface: pan/zoom freely, then Next. Full-surface anchor, no dim. The card
         // hugs the left edge (never centered) so the middle of the canvas stays clear to drag on - a centered
         // card sits right over the area the beat asks you to work.
         id: 'canvas',
         anchorKey: 'map-canvas',
         titleKey: 'Tutorial.maps.canvas_title',
         bodyKey: 'Tutorial.maps.canvas_body',
         placement: 'left',
         interaction: 'anchor-only',
         scrim: 'none',
         advance: { on: 'next-click' },
      },
      {
         // The authoring toolbar. Ensure Edit so its creation tools are present (the demo opens in Edit; this
         // keeps back-nav honest). Dim - the bar is a real rect.
         id: 'toolbar',
         onArrive: { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
         anchorKey: 'map-toolbar',
         titleKey: 'Common.theToolbar',
         bodyKey: 'Tutorial.maps.toolbar_body',
         placement: 'top',
         advance: { on: 'next-click' },
      },
      {
         // The View/Edit gate (a sidebar control shared tree-wide). Drive Edit so the walk stays in the
         // authoring mode the rest of the tour needs.
         id: 'mode',
         onArrive: { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
         anchorKey: 'map-mode-toggle',
         titleKey: 'Tutorial.maps.mode_title',
         bodyKey: 'Tutorial.maps.mode_body',
         placement: 'right',
         advance: { on: 'next-click' },
      },
      {
         // Arm the region tool (rect shape) so the gate that follows draws a simple box; back-nav re-arms it.
         id: 'region-tool',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'region' } },
            { type: 'map', action: { kind: 'setRegionKind', regionKind: 'rect' } },
         ],
         anchorKey: 'map-tool-region',
         titleKey: 'Tutorial.maps.regionTool_title',
         bodyKey: 'Tutorial.maps.regionTool_body',
         placement: 'top',
         advance: { on: 'next-click' },
      },
      {
         // Gate: the user drags out a region on the lit canvas. The fixture's one region sets the baseline, so
         // the count gate can't be pre-satisfied. Lit + anchor-only so the drag reaches the surface. A fresh
         // region opens its detail window; close it on the way forward so it doesn't linger over later beats.
         id: 'draw-region',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'region' } },
            { type: 'map', action: { kind: 'setRegionKind', regionKind: 'rect' } },
         ],
         onForward: { type: 'map', action: { kind: 'closeAllPlaces' } },
         anchorKey: 'map-canvas',
         titleKey: 'Tutorial.maps.drawRegion_title',
         bodyKey: 'Tutorial.maps.drawRegion_body',
         // Left edge, never centered - the middle of the canvas must stay clear for the drag.
         placement: 'left',
         interaction: 'anchor-only',
         scrim: 'none',
         advance: {
            on: 'user-action',
            signal: { kind: 'store', predicate: () => displayedRegionCount() > DEMO_MAP_REGION_BASELINE },
         },
      },
      {
         // Arm the Pin tool (its POI subtype) for the place gate; back-nav re-arms it.
         id: 'poi-tool',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'poi' } },
         ],
         anchorKey: 'map-tool-poi',
         titleKey: 'Tutorial.maps.poiTool_title',
         bodyKey: 'Tutorial.maps.poiTool_body',
         placement: 'top',
         advance: { on: 'next-click' },
      },
      {
         // Gate: the user drops a POI on the lit canvas. The fixture's one POI sets the baseline. A new POI opens
         // its detail window; close it on the way forward so it doesn't linger over later beats.
         id: 'place-poi',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'poi' } },
         ],
         onForward: { type: 'map', action: { kind: 'closeAllPlaces' } },
         anchorKey: 'map-canvas',
         titleKey: 'Tutorial.maps.placePoi_title',
         bodyKey: 'Tutorial.maps.placePoi_body',
         // Left edge, never centered - the middle of the canvas must stay clear for the click.
         placement: 'left',
         interaction: 'anchor-only',
         scrim: 'none',
         advance: {
            on: 'user-action',
            signal: { kind: 'store', predicate: () => displayedPoiCount() > DEMO_MAP_POI_BASELINE },
         },
      },
      {
         // Quick-pins are narrated, not gated: drive the quick subtype so the picker (with the pre-seeded legend
         // type) mounts, and anchor it. Dim - the picker rides above the toolbar as a real rect.
         id: 'quick-pins',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'quick' } },
         ],
         anchorKey: 'map-tool-quick',
         titleKey: 'Tutorial.maps.quickPins_title',
         bodyKey: 'Tutorial.maps.quickPins_body',
         placement: 'top',
         advance: { on: 'next-click' },
      },
      {
         // Routes, measurements, and the scale bar, narrated over the Path tool. Drive it so the tool reads armed.
         id: 'routes',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'path' } },
         ],
         anchorKey: 'map-tool-path',
         titleKey: 'Tutorial.maps.routes_title',
         bodyKey: 'Tutorial.maps.routes_body',
         placement: 'top',
         advance: { on: 'next-click' },
      },
      {
         // The tag-filterable legend, narrated. Drop to Select so no arming bar obscures the panel. The panel is
         // a real rect on the left - dim is fine.
         id: 'legend',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'select' } },
         ],
         anchorKey: 'map-legend',
         titleKey: 'Tutorial.maps.legend_title',
         bodyKey: 'Tutorial.maps.legend_body',
         placement: 'right',
         advance: { on: 'next-click' },
      },
      {
         // Submaps, narrated over the lit canvas at the root: the pre-seeded region opens into its own map.
         // Drive Select + the root so the region is enterable and the next gate starts from the top.
         id: 'submaps',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'select' } },
            { type: 'map', action: { kind: 'goToRoot' } },
         ],
         anchorKey: 'map-canvas',
         titleKey: 'Tutorial.maps.submaps_title',
         bodyKey: 'Tutorial.maps.submaps_body',
         // Left edge, not centered: the card must clear the region it points at (a centered card sits right
         // over it on the full-canvas anchor).
         placement: 'left',
         interaction: 'anchor-only',
         scrim: 'none',
         advance: { on: 'next-click' },
      },
      {
         // Gate: the user descends into the pre-built submap. Drive back to the root on arrive so the descent is
         // a real hop (never pre-satisfied); the gate flips when the displayed node becomes the child.
         id: 'descend',
         onArrive: [
            { type: 'map', action: { kind: 'setMapMode', mode: 'edit' } },
            { type: 'map', action: { kind: 'setTool', tool: 'select' } },
            { type: 'map', action: { kind: 'goToRoot' } },
         ],
         anchorKey: 'map-canvas',
         titleKey: 'Tutorial.maps.descend_title',
         bodyKey: 'Tutorial.maps.descend_body',
         // Left edge, not centered: the card must leave the region visible AND clickable so the user can
         // click its Enter chip to descend (a centered card covers it and blocks the click).
         placement: 'left',
         interaction: 'anchor-only',
         scrim: 'none',
         advance: {
            on: 'user-action',
            signal: { kind: 'store', predicate: inDemoSubmap },
         },
      },
      {
         // In the submap: the breadcrumb walks back out. Re-descend on arrive so back-nav restores the child;
         // ascend to the root on the way forward so the wrap reads at the top.
         id: 'breadcrumb',
         onArrive: { type: 'map', action: { kind: 'enterRegion', regionId: DEMO_MAP_REGION_ID } },
         onForward: { type: 'map', action: { kind: 'goToRoot' } },
         anchorKey: 'map-breadcrumb',
         titleKey: 'Tutorial.maps.breadcrumb_title',
         bodyKey: 'Tutorial.maps.breadcrumb_body',
         placement: 'bottom',
         advance: { on: 'next-click' },
      },
      {
         // Wrap at the root: undo, shortcuts, the command palette, and maps as drawer citizens (save/park/export),
         // narrated WITHOUT driving them (those cross the zero-write boundary).
         id: 'wrap',
         onArrive: { type: 'map', action: { kind: 'goToRoot' } },
         titleKey: 'Tutorial.maps.wrap_title',
         bodyKey: 'Tutorial.maps.wrap_body',
         placement: 'center',
         advance: { on: 'next-click' },
      },
   ],
};
