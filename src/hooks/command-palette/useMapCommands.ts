/*
 * The Map palette group. The selected-region entries follow the map store live.
 */

// -- Hook Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Layers, X, MapPin as MapPinIcon, SquareDashedMousePointer, CornerLeftUp, Stamp, Spline, Ruler, Lock, Link2, PackageOpen, FileUp, Save, Map as MapIcon } from 'lucide-react';

// -- Utils Imports --
import { exportActiveMap } from '@/lib/maps/exportActiveMap';

// -- Store and Hook Imports --
import { useSaveMapToDrawer } from '@/hooks/useSaveMapToDrawer';
import { useMapStore } from '@/lib/stores/mapStore';
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Type Imports --
import type { FeatureCommands } from '@/features/ui/featureUi';
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';

export function useMapCommands(): FeatureCommands {
   const { t: t } = useTranslation();
   const { saveMapToDrawer } = useSaveMapToDrawer();
   const { createMapTab } = useTabManagerActions();

   // The selected region drives the Extract/Link commands (map scope): both need a region selected in Edit mode,
   // and Extract additionally needs an owned region with content. Reactive so the commands appear/vanish live.
   const mapSelectedRegionId = useMapStore((state) => state.selectedRegionId);
   const mapRegionEditable = useMapStore((state) => !state.viewLocked);
   const mapExtractableRegionIds = useMapStore((state) => state.extractableRegionIds);
   const showMapLinkRegion = !!mapSelectedRegionId && mapRegionEditable;
   const showMapExtractRegion = showMapLinkRegion && mapExtractableRegionIds.includes(mapSelectedRegionId);

   const own: ScopedCommand[] = [
      // Map-tab scoped (shown only on a map tab). They drive the singleton map store non-reactively: the
      // region tool arms a drag-to-draw, and up-one-level ascends (a no-op at the root).
      { id: 'mapRegionTool', scope: 'map', label: t('CommandPalette.commands.mapRegionTool'), keywords: ['region', 'area', 'nest', 'child', 'draw', 'map'], icon: SquareDashedMousePointer, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.setTool('region') },
      { id: 'mapPoiTool', scope: 'map', label: t('CommandPalette.commands.mapPoiTool'), keywords: ['poi', 'point', 'pin', 'marker', 'place', 'interest', 'map'], icon: MapPinIcon, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.setTool('poi') },
      { id: 'mapQuickTool', scope: 'map', label: t('CommandPalette.commands.mapQuickTool'), keywords: ['quick', 'pin', 'stamp', 'legend', 'marker', 'map'], icon: Stamp, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.setTool('quick') },
      { id: 'mapPathTool', scope: 'map', label: t('CommandPalette.commands.mapPathTool'), keywords: ['path', 'route', 'trail', 'line', 'draw', 'road', 'map'], icon: Spline, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.setTool('path') },
      { id: 'mapMeasureTool', scope: 'map', label: t('CommandPalette.commands.mapMeasureTool'), keywords: ['measure', 'ruler', 'compass', 'distance', 'radius', 'area', 'circle', 'map'], icon: Ruler, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.setTool('measure') },
      { id: 'mapCalibrateTool', scope: 'map', label: t('CommandPalette.commands.mapCalibrateTool'), keywords: ['calibrate', 'scale', 'ruler', 'units', 'distance', 'set', 'map'], icon: Ruler, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.setTool('calibrate') },
      { id: 'mapAssembleTool', scope: 'map', label: t('CommandPalette.commands.mapAssembleTool'), keywords: ['assemble', 'compose', 'layers', 'stitch', 'images', 'base', 'map'], icon: Layers, group: t('CommandPalette.groups.map'), action: () => void useMapStore.getState().actions.enterAssemble() },
      { id: 'mapToggleViewLock', scope: 'map', label: t('CommandPalette.commands.mapToggleViewLock'), keywords: ['view', 'edit', 'lock', 'mode', 'toggle', 'read', 'author', 'map'], icon: Lock, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.toggleMapMode() },
      { id: 'mapGoUp', scope: 'map', label: t('CommandPalette.commands.mapGoUp'), keywords: ['up', 'back', 'parent', 'ascend', 'level', 'map'], icon: CornerLeftUp, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.goUp() },
      { id: 'mapClearFilter', scope: 'map', label: t('CommandPalette.commands.mapClearFilter'), keywords: ['clear', 'filter', 'tag', 'legend', 'dim', 'hide', 'show', 'all', 'reset', 'map'], icon: X, group: t('CommandPalette.groups.map'), action: () => { const actions = useMapStore.getState().actions; actions.clearHiddenTags(); actions.clearLegendDim(); } },
      // Selected-region ops: they open the shared Extract/Link flow on the selected region. Present only when a
      // region is selected in Edit mode (Extract also requires an owned region with content), so they never no-op.
      ...(showMapExtractRegion ? [
         { id: 'mapExtractRegion', scope: 'map' as const, label: t('CommandPalette.commands.mapExtractRegion'), keywords: ['extract', 'region', 'area', 'promote', 'standalone', 'submap', 'map'], icon: PackageOpen, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.requestRegionOp('extract', mapSelectedRegionId) },
      ] : []),
      ...(showMapLinkRegion ? [
         { id: 'mapLinkRegion', scope: 'map' as const, label: t('CommandPalette.commands.mapLinkRegion'), keywords: ['link', 'region', 'area', 'existing', 'reference', 'connect', 'map'], icon: Link2, group: t('CommandPalette.groups.map'), action: () => useMapStore.getState().actions.requestRegionOp('link', mapSelectedRegionId) },
      ] : []),
   ];

   return {
      own,
      newTab: [
         { id: 'newMap', scope: 'global', label: t('CommandPalette.commands.newMap'), keywords: ['tab', 'new', 'map', 'territory', 'battlemap', 'image'], icon: MapIcon, group: t('CommandPalette.groups.tabs'), action: () => { void createMapTab(); } },
      ],
      export: [
         { id: 'exportMap', scope: 'map', label: t('CommandPalette.commands.exportMap'), keywords: ['export', 'map', 'save', 'file', '.cotm'], icon: FileUp, group: t('CommandPalette.groups.export'), action: () => exportActiveMap(t) },
         { id: 'saveMapToDrawer', scope: 'map', label: t('CommandPalette.commands.saveMapToDrawer'), keywords: ['save', 'drawer', 'store', 'persist', 'map'], icon: Save, group: t('CommandPalette.groups.export'), action: saveMapToDrawer },
      ],
   };
}
