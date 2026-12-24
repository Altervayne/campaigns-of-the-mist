// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, ChevronsRight, Link2, Link2Off, Wrench } from 'lucide-react';

// -- Component Imports --
import { MapPlaceWindow } from './MapPlaceWindow';
import { MapRegionAppearance, MapRegionTextureExtras } from './MapRegionEditExtras';
import { MapRegionSubAreaEdit, MapRegionSubAreaView } from './MapRegionSubAreaSection';

// -- Geometry Imports --
import { regionCentroidWorld, regionWorldAABB } from '@/lib/maps/regionGeometry';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/*
 * The region detail window: a thin wrapper over the shared `MapPlaceWindow`. A region is a place whose
 * ACTION is Enter (descends into its child map via the fly-in, seeded with the region's projected bbox);
 * its appearance is a fill colour (on the name row) plus a texture + scale (after the description), with no
 * target - its geometry is the shape, edited by the region tool. A freshly-drawn region (no name yet) opens
 * straight in edit so it can be named.
 */

interface MapRegionWindowProps {
   region: MapRegion;
   clipRect: { left: number; top: number; width: number; height: number };
   viewport: { x: number; y: number; zoom: number };
   /** Position in the open-set: drives the cascade stagger and the stack z-index. */
   cascadeIndex: number;
   zIndex: number;
   onFocus: () => void;
}

export function MapRegionWindow({ region, clipRect, viewport, cascadeIndex, zIndex, onFocus }: MapRegionWindowProps) {
   const { t } = useTranslation();
   const { closePlace, deleteRegion, updateRegionDetail, enterRegion, requestRegionOp } = useMapActions();
   const editable = useMapEditable();
   const broken = useMapStore((state) => state.brokenLinkRegionIds).includes(region.id);
   // The header square carries the state: owned keeps the enter chevron; a link shows the link glyph, broken the dead one.
   const headerIcon = region.target.kind === 'owned' ? ChevronsRight : broken ? Link2Off : Link2;

   const enter = () => {
      const aabb = regionWorldAABB(region);
      enterRegion(region, {
         x: viewport.x + aabb.x * viewport.zoom,
         y: viewport.y + aabb.y * viewport.zoom,
         width: aabb.width * viewport.zoom,
         height: aabb.height * viewport.zoom,
      });
   };

   const centroid = regionCentroidWorld(region);
   const initialScreen = {
      x: clipRect.left + viewport.x + centroid.x * viewport.zoom + 16,
      y: clipRect.top + viewport.y + centroid.y * viewport.zoom - 24,
   };

   return (
      <MapPlaceWindow
         placeId={region.id}
         name={region.label}
         body={region.body}
         coverAssetHash={region.coverAssetHash}
         headerIcon={headerIcon}
         headerColor={region.color}
         clipRect={clipRect}
         initialScreen={initialScreen}
         cascadeIndex={cascadeIndex}
         zIndex={zIndex}
         onFocus={onFocus}
         persistKey="map-region"
         initialEditing={!region.label.trim() && !region.body}
         untitledLabel={t('MapView.region.untitled')}
         deleteLabel={t('MapView.region.delete')}
         onClose={() => closePlace('region', region.id)}
         onDelete={() => void deleteRegion(region.id)}
         onRename={(name) => void updateRegionDetail(region.id, { label: name })}
         onEditBody={(body) => void updateRegionDetail(region.id, { body })}
         onSetCover={(coverAssetHash) => void updateRegionDetail(region.id, { coverAssetHash })}
         onRemoveCover={() => void updateRegionDetail(region.id, { coverAssetHash: undefined })}
         readOnly={!editable}
         nameAdornment={<MapRegionAppearance region={region} />}
         editExtras={<MapRegionTextureExtras region={region} />}
         extraSections={<MapRegionSubAreaEdit region={region} />}
         viewExtras={<MapRegionSubAreaView region={region} />}
         actionSlot={
            broken && editable ? (
               // A broken link can't be entered; route to the repair flow (same fix-broken path as the sub-area section).
               <button
                  type="button"
                  onClick={() => requestRegionOp('link', region.id)}
                  className="flex items-center justify-center gap-1.5 rounded-sm bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
               >
                  <Wrench className="h-4 w-4" />
                  {t('MapView.subArea.fixBroken')}
               </button>
            ) : (
               // A broken link in read-only View has no repair affordance, so Enter is disabled rather than a no-op.
               <button
                  type="button"
                  onClick={enter}
                  disabled={broken}
                  className="flex items-center justify-center gap-1.5 rounded-sm bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:opacity-50"
               >
                  {t('MapView.region.enter')}
                  <ChevronRight className="h-4 w-4" />
               </button>
            )
         }
      />
   );
}
