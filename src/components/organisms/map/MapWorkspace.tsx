// -- React Imports --
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Component Imports --
import { MapEmptyState } from './MapEmptyState';
import { MapImageLayer } from './MapImageLayer';
import { MapAssembleLayer } from './MapAssembleLayer';
import { MapAssembleToolbar } from './MapAssembleToolbar';
import { MapImportOverlay } from './MapImportOverlay';
import { MapTileProgressChip } from './MapTileProgressChip';
import { MapBreadcrumb } from './MapBreadcrumb';
import { MapToolbar } from './MapToolbar';
import { MapScaleBar } from './MapScaleBar';
import { MapLegendPanel } from './MapLegendPanel';
import { MapTransitionController } from './MapTransitionController';
import { MapLevelCrossfade } from './MapLevelCrossfade';
import { MistSpinner } from '@/components/molecules/MistSpinner';
import { MAP_FROST } from './mapChrome';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { isElementWindowTarget } from '@/lib/elementWindow/elementWindowDom';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Hook Imports --
import { useMapLocationMembership } from './useMapTagMembership';

// -- Utils Imports --
import { estimateStorageUsage, STORAGE_SOFT_CAP_BYTES } from '@/lib/assets/assetGarbageCollector';

/*
 * The Maps workspace surface. A map tab is a tree; this shows the currently displayed node (from the
 * singleton store, whose descent marker the region overlays / breadcrumb drive) and switches between: a
 * spinner while a node loads, the empty-state importer until an image is set, the pan/zoom image layer once
 * it is, and the assemble surface while the assemble tool is armed. Node content rides a fly-in
 * (`MapTransitionController`); the breadcrumb + toolbar are chrome
 * over it. Owns the import flow, and flushes the pending viewport on unmount (the surface unmounts on a tab
 * switch with no onBlur). Esc drops an armed authoring tool back to select, else ascends one level.
 */

export function MapWorkspace() {
   const { t } = useTranslation();
   const map = useMapStore((state) => state.map);
   const status = useMapStore((state) => state.status);
   // The level cross-fade owns the loading visual while it runs: a frozen cover (`previousLevel`) stands in for
   // the full-surface spinner, and the image layer suppresses its own reveal fade so the dissolve is the one fade.
   const transition = useMapStore((state) => state.transition);
   const previousLevel = useMapStore((state) => state.previousLevel);
   const importing = useMapStore((state) => state.importing);
   const tool = useMapStore((state) => state.tool);
   const hasLegend = useMapStore((state) => state.legend.length > 0);
   // The legend panel also lists the tags in use on this node, so a tagged-but-typeless map still needs it.
   const { inUseTagIds } = useMapLocationMembership();
   const hasInUseTags = inUseTagIds.size > 0;
   const tilesetStatus = useMapStore((state) => state.map?.tileset?.status);
   const { setImage, flushViewport, goUp, setTool, enterAssemble, bakeAssembly } = useMapStore((state) => state.actions);
   const assembling = tool === 'assemble';

   // The surface unmounts on tab switch (no onBlur), so persist any pending camera on the way out.
   useEffect(() => () => flushViewport(), [flushViewport]);

   // Esc: drop an armed authoring tool back to select, else ascend one level. Ignore while typing in a field.
   useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key !== 'Escape' || isElementWindowTarget(event.target)) return;
         const target = event.target as HTMLElement | null;
         if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
         const state = useMapStore.getState();
         if (state.tool !== 'select') setTool('select');
         else if (state.nav.trail.length > 1) goUp();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
   }, [goUp, setTool]);

   const handleImport = useCallback(async (file: File) => {
      const toastId = toast.loading(t('Notifications.map.importing'));
      try {
         await setImage(file);
         toast.success(t('Notifications.map.imported'), { id: toastId });
         // A big battlemap can approach the soft cap; a gentle, non-blocking heads-up points at "Reclaim space".
         const usage = await estimateStorageUsage();
         if (usage !== null && usage > STORAGE_SOFT_CAP_BYTES) {
            toast(t('Notifications.map.storageHigh'));
         }
      } catch {
         toast.error(t('Notifications.general.importFailed'), { id: toastId });
      }
   }, [setImage, t]);

   const handleBake = useCallback(async () => {
      const toastId = toast.loading(t('Notifications.map.baking'));
      try {
         await bakeAssembly();
         toast.success(t('Notifications.map.baked'), { id: toastId });
      } catch {
         toast.error(t('Notifications.general.importFailed'), { id: toastId });
      }
   }, [bakeAssembly, t]);

   return (
      <div className="absolute inset-0 bg-background" data-tutorial="map-canvas">
         {status === 'loading' && !map && !previousLevel ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
               <MistSpinner variant="disc" size={32} label={t('MapView.loading')} />
            </div>
         ) : null}

         {map ? (
            <MapTransitionController>
               {assembling ? (
                  // Assemble edits the source layers; keyed by node so descent remounts the surface.
                  <MapAssembleLayer key={`assemble-${map.id}`} />
               ) : map.imageAssetHash ? (
                  // Key by id so descending/ascending remounts the layer (fresh camera seed + textures).
                  <MapImageLayer key={map.id} map={map} suppressReveal={!!transition} />
               ) : (
                  <MapEmptyState onImport={(file) => void handleImport(file)} onAssemble={() => void enterAssemble()} />
               )}
            </MapTransitionController>
         ) : null}

         {/* Frozen outgoing level, dissolving as the incoming level decodes (level descent/ascent only). */}
         <MapLevelCrossfade />

         {/* Chrome over the node content. */}
         <MapBreadcrumb />
         {map?.imageAssetHash && !assembling ? <MapToolbar /> : null}
         {assembling ? <MapAssembleToolbar onBake={() => void handleBake()} /> : null}
         {map?.imageAssetHash && !assembling ? <MapScaleBar /> : null}
         {map?.imageAssetHash && (hasLegend || hasInUseTags) && !assembling ? <MapLegendPanel inUseTagIds={inUseTagIds} /> : null}
         <MapTileProgressChip />
         {tilesetStatus === 'error' ? (
            <div className={cn('absolute bottom-4 left-4 z-10 rounded-md px-3 py-1.5 text-xs text-muted-foreground', MAP_FROST)}>
               {t('MapView.tilingFailed')}
            </div>
         ) : null}

         {importing ? <MapImportOverlay /> : null}
      </div>
   );
}
