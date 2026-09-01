// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ArrowUpRight, Check, Link2Off, Pencil, Trash2 } from 'lucide-react';

// -- Component Imports --
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { MapPoiEditor } from './MapPoiEditor';
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';
import MarkdownContent from '@/components/molecules/MarkdownContent';

// -- Hook / Portal Imports --
import { useEntityTags } from '@/hooks/tags/useEntityTags';
import { useLinkMetadata } from '@/hooks/useLinkMetadata';
import { parseLinkHref } from '@/lib/portals/linkTarget';
import { activateLinkTarget } from '@/lib/portals/activateLinkTarget';
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Store Imports --
import { useMapActions, DEFAULT_POI_NAME } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapPoi } from '@/lib/types/map';
import type { NoteHeading } from '@/lib/notes/noteOutline';

/*
 * The POI detail window: a draggable, non-modal floating panel (reuses `BoardFloatingWindow`, which owns
 * the drag + the pointer-bubble stopPropagation). View-first - name, tag chips, rendered markdown, and an
 * Open button that runs the target - with a pencil that flips to the edit form. A freshly-placed POI (still
 * the default name, no target/body) opens straight in edit so it can be named. Chrome is theme-tokened.
 */

const WINDOW_WIDTH = 360;
const NO_HEADINGS: NoteHeading[] = [];

interface MapPoiWindowProps {
   poi: MapPoi;
   clipRect: { left: number; top: number; width: number; height: number };
   /** The surface viewport, to anchor the window near the pin. */
   viewport: { x: number; y: number; zoom: number };
}

export function MapPoiWindow({ poi, clipRect, viewport }: MapPoiWindowProps) {
   const { t } = useTranslation();
   const { openPoi, deletePin } = useMapActions();
   const actions = useTabManagerActions();
   const { tags } = useEntityTags('mapLocation', poi.id);

   const [editing, setEditing] = useState(() => poi.name === DEFAULT_POI_NAME && !poi.target && !poi.body);

   const linkTarget = poi.target ? parseLinkHref(poi.target) : null;
   const metadata = useLinkMetadata(linkTarget, NO_HEADINGS);
   const targetDead = !!linkTarget && metadata?.exists === false;

   const openTarget = () => {
      if (!linkTarget) return;
      activateLinkTarget(linkTarget, { host: { kind: 'tab' }, actions, t, originItemId: poi.id, toName: poi.name });
   };

   // Anchor near the pin (absolute screen coords); the window clamps itself to the surface rect.
   const initialScreen = {
      x: clipRect.left + viewport.x + poi.x * viewport.zoom + 16,
      y: clipRect.top + viewport.y + poi.y * viewport.zoom - 24,
   };

   return (
      <BoardFloatingWindow
         initialScreen={initialScreen}
         clipRect={clipRect}
         width={WINDOW_WIDTH}
         title={poi.name.trim() || t('MapView.poi.untitled')}
         onClose={() => openPoi(null)}
      >
         {editing ? (
            <div className="flex flex-col">
               <MapPoiEditor poi={poi} />
               <div className="flex justify-end gap-2 border-t border-border px-3 py-2">
                  <button type="button" onClick={() => setEditing(false)} className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
                     <Check className="h-4 w-4" />
                     {t('MapView.poi.done')}
                  </button>
               </div>
            </div>
         ) : (
            <div className="flex flex-col gap-3 p-3" onPointerDown={(event) => event.stopPropagation()}>
               {/* Actions + tag chips */}
               <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap gap-1">
                     {tags.map((tag) => (
                        <span key={tag.id} className="flex items-center gap-1 rounded-full border border-border bg-muted/50 py-0.5 pl-0.5 pr-2 text-xs text-foreground">
                           <TagGlyph tag={tag} className="h-4 w-4" />
                           <span className="max-w-[9rem] truncate">{tag.name}</span>
                        </span>
                     ))}
                  </div>
                  <div className="flex shrink-0 gap-1">
                     <button type="button" title={t('Common.edit')} aria-label={t('Common.edit')} onClick={() => setEditing(true)} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
                        <Pencil className="h-4 w-4" />
                     </button>
                     <button type="button" title={t('MapView.poi.delete')} aria-label={t('MapView.poi.delete')} onClick={() => void deletePin(poi.id)} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
                        <Trash2 className="h-4 w-4" />
                     </button>
                  </div>
               </div>

               {/* Body */}
               {poi.body ? (
                  <div className="text-sm text-foreground [&_p:last-child]:mb-0">
                     <MarkdownContent content={poi.body} />
                  </div>
               ) : (
                  <p className="text-sm italic text-muted-foreground">{t('MapView.poi.emptyBody')}</p>
               )}

               {/* Open the target */}
               {linkTarget ? (
                  <button
                     type="button"
                     onClick={openTarget}
                     className="flex items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:border-primary/50 hover:bg-primary/5"
                  >
                     {targetDead ? <Link2Off className="h-4 w-4 text-muted-foreground" /> : <ArrowUpRight className="h-4 w-4 text-primary" />}
                     <span className="truncate">
                        {targetDead ? t('MapView.poi.targetMissing') : metadata?.exists ? t('MapView.poi.openNamed', { name: metadata.displayName }) : t('MapView.poi.open')}
                     </span>
                  </button>
               ) : null}
            </div>
         )}
      </BoardFloatingWindow>
   );
}
