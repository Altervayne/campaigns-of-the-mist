// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ArrowUpRight, Link2Off } from 'lucide-react';

// -- Component Imports --
import { MapPlaceWindow } from './MapPlaceWindow';
import { MapPoiAppearance, MapPoiTarget } from './MapPoiEditExtras';

// -- Icon Resolver Imports --
import { resolvePortalIcon } from '@/lib/board/portalIcons';

// -- Hook / Portal Imports --
import { useLinkMetadata } from '@/hooks/useLinkMetadata';
import { parseLinkHref } from '@/lib/portals/linkTarget';
import { activateLinkTarget } from '@/lib/portals/activateLinkTarget';
import { shouldOpenLinkInWindow } from '@/lib/portals/elementWindowLink';
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Store Imports --
import { useMapActions, useMapEditable, DEFAULT_POI_NAME } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapPoi } from '@/lib/types/map';
import type { NoteHeading } from '@/lib/notes/noteOutline';

/*
 * The POI detail window: a thin wrapper over the shared `MapPlaceWindow`. Its action is Open (runs the
 * `cotm://` target through the shared link core); its appearance (colour + icon) rides the name row and its
 * target sits after the description. A freshly-placed POI (still the default name, no target/body) opens
 * straight in edit.
 */

const NO_HEADINGS: NoteHeading[] = [];

interface MapPoiWindowProps {
   poi: MapPoi;
   clipRect: { left: number; top: number; width: number; height: number };
   viewport: { x: number; y: number; zoom: number };
   /** Position in the open-set: drives the cascade stagger and the stack z-index. */
   cascadeIndex: number;
   zIndex: number;
   onFocus: () => void;
}

export function MapPoiWindow({ poi, clipRect, viewport, cascadeIndex, zIndex, onFocus }: MapPoiWindowProps) {
   const { t } = useTranslation();
   const { closePlace, deletePin, updatePoi } = useMapActions();
   const editable = useMapEditable();
   const actions = useTabManagerActions();

   const linkTarget = poi.target ? parseLinkHref(poi.target) : null;
   const metadata = useLinkMetadata(linkTarget, NO_HEADINGS);
   const targetDead = !!linkTarget && metadata?.exists === false;

   const openTarget = () => {
      if (!linkTarget) return;
      activateLinkTarget(linkTarget, { host: { kind: 'tab' }, actions, t, originItemId: poi.id, toName: poi.name, elementInWindow: shouldOpenLinkInWindow() });
   };

   const initialScreen = {
      x: clipRect.left + viewport.x + poi.x * viewport.zoom + 16,
      y: clipRect.top + viewport.y + poi.y * viewport.zoom - 24,
   };

   return (
      <MapPlaceWindow
         placeId={poi.id}
         name={poi.name}
         body={poi.body}
         coverAssetHash={poi.coverAssetHash}
         headerIcon={resolvePortalIcon(poi.icon || 'map-pin')}
         headerColor={poi.color}
         clipRect={clipRect}
         initialScreen={initialScreen}
         cascadeIndex={cascadeIndex}
         zIndex={zIndex}
         onFocus={onFocus}
         persistKey="map-poi"
         initialEditing={poi.name === DEFAULT_POI_NAME && !poi.target && !poi.body}
         untitledLabel={t('MapView.poi.untitled')}
         deleteLabel={t('MapView.poi.delete')}
         onClose={() => closePlace('poi', poi.id)}
         onDelete={() => void deletePin(poi.id)}
         onRename={(name) => void updatePoi(poi.id, { name })}
         onEditBody={(body) => void updatePoi(poi.id, { body })}
         onSetCover={(coverAssetHash) => void updatePoi(poi.id, { coverAssetHash })}
         onRemoveCover={() => void updatePoi(poi.id, { coverAssetHash: undefined })}
         readOnly={!editable}
         nameAdornment={<MapPoiAppearance poi={poi} />}
         editExtras={<MapPoiTarget poi={poi} />}
         actionSlot={
            linkTarget ? (
               targetDead ? (
                  <button
                     type="button"
                     onClick={openTarget}
                     className="flex items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent"
                  >
                     <Link2Off className="h-4 w-4" />
                     <span className="truncate">{t('MapView.poi.targetMissing')}</span>
                  </button>
               ) : (
                  <button
                     type="button"
                     onClick={openTarget}
                     className="flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                  >
                     <ArrowUpRight className="h-4 w-4" />
                     <span className="truncate">{metadata?.exists ? t('MapView.poi.openNamed', { name: metadata.displayName }) : t('MapView.poi.open')}</span>
                  </button>
               )
            ) : null
         }
      />
   );
}
