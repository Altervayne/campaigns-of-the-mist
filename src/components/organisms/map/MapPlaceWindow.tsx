// -- React Imports --
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ImagePlus, Pencil, Trash2, X } from 'lucide-react';

// -- Component Imports --
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { TagPicker } from '@/components/molecules/tags/TagPicker';
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';
import MarkdownContent from '@/components/molecules/MarkdownContent';

// -- Hook Imports --
import { useEntityTags } from '@/hooks/tags/useEntityTags';
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl';
import { useImageUpload } from '@/hooks/useImageUpload';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { readableTextColor } from '@/lib/color';

// -- Type Imports --
import type { LucideIcon } from 'lucide-react';

/*
 * The shared "map place" detail window for both POIs and regions - a place has a name, tags, a markdown
 * description, and an optional cover image; it differs only in its ACTION (a POI opens its target, a region
 * enters its child) and its edit EXTRAS (a POI adds appearance + target; a region has none). Reuses
 * `BoardFloatingWindow` (drag + pointer-bubble stop), the `mapLocation` tag join, and the shared image
 * pipeline. View-first: cover hero + tags + description + the action button; a pencil flips to edit. A tall
 * body scrolls inside the window. Chrome is theme-tokened.
 */

const WINDOW_WIDTH = 360;

/** Per-window screen stagger so windows for near/identical anchors don't stack exactly (from the array index). */
const CASCADE_OFFSET = 24;

interface MapPlaceWindowProps {
   /** The place's id, the `mapLocation` tag join entityId. */
   placeId: string;
   name: string;
   body: string | undefined;
   coverAssetHash: string | undefined;
   /** The place's type glyph for the header square (a POI's icon, or the region's enter chevron). */
   headerIcon: LucideIcon;
   /** The place's colour, tinting the header square (falls back to a neutral surface). */
   headerColor: string | undefined;
   clipRect: { left: number; top: number; width: number; height: number };
   /** Absolute screen anchor near the place; the window clamps itself to `clipRect`. */
   initialScreen: { x: number; y: number };
   /** This window's position in the open-set; drives the cascade stagger and (via `zIndex`) the stack order. */
   cascadeIndex: number;
   /** Per-window z-index (front-most highest). */
   zIndex: number;
   /** Brings this window to front (on a pointer-down anywhere in it). */
   onFocus: () => void;
   initialEditing: boolean;
   untitledLabel: string;
   deleteLabel: string;
   onClose: () => void;
   onDelete: () => void;
   onRename: (name: string) => void;
   onEditBody: (body: string) => void;
   onSetCover: (assetHash: string) => void;
   onRemoveCover: () => void;
   /** The kind-specific action button, shown in view mode (Open / Enter). */
   actionSlot: ReactNode;
   /** Kind-specific extra edit controls (a POI's appearance + target); a region passes none. */
   editExtras?: ReactNode;
   /** When true (the map's locked View mode), the window is display-only: no edit flip, rename, extras, or delete; the body, cover, and action stay. */
   readOnly?: boolean;
   /** Stable key under which this place kind's window size is remembered (POI vs region). */
   persistKey: string;
}

const SECTION_LABEL = 'text-xs font-medium text-muted-foreground';
const FIELD = 'w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none';

export function MapPlaceWindow(props: MapPlaceWindowProps) {
   const { placeId, name, body, coverAssetHash, headerIcon: HeaderIcon, headerColor, clipRect, initialScreen, cascadeIndex, zIndex, onFocus, initialEditing, untitledLabel, deleteLabel, onClose, onDelete, onRename, onEditBody, onSetCover, onRemoveCover, actionSlot, editExtras, readOnly, persistKey } = props;
   const { t } = useTranslation();
   const { tags } = useEntityTags('mapLocation', placeId);
   const { url: coverUrl } = useAssetObjectUrl(coverAssetHash ?? null);
   const { fileInputRef, open: openCoverPicker, isProcessing: coverProcessing, handleFileSelected: onCoverFileSelected, cropperDialog } = useImageUpload(onSetCover, { aspect: 'free' });

   // View mode never flips to edit, regardless of the fresh-place default.
   const [editingState, setEditing] = useState(initialEditing);
   const editing = editingState && !readOnly;
   const [nameBuffer, setNameBuffer] = useState(name);
   const [bodyBuffer, setBodyBuffer] = useState(body ?? '');

   // Stagger the seeded anchor by the open-set index so windows for near/identical anchors don't stack exactly
   // (pure from the index, so it survives StrictMode); the adapter's surface clamp then keeps it in view.
   const seededScreen = { x: initialScreen.x + cascadeIndex * CASCADE_OFFSET, y: initialScreen.y + cascadeIndex * CASCADE_OFFSET };

   return (
      <BoardFloatingWindow
         initialScreen={seededScreen}
         clipRect={clipRect}
         width={WINDOW_WIDTH}
         persistKey={persistKey}
         zIndex={zIndex}
         onFocus={onFocus}
         title={name.trim() || untitledLabel}
         leading={
            <span
               className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded', !headerColor && 'bg-muted')}
               style={headerColor ? { backgroundColor: headerColor } : undefined}
            >
               <HeaderIcon className={cn('h-3 w-3', !headerColor && 'text-muted-foreground')} style={headerColor ? { color: readableTextColor(headerColor) } : undefined} />
            </span>
         }
         onClose={onClose}
      >
         {editing ? (
            <div className="flex flex-col">
               <div className="flex flex-col gap-3 p-3">
                  {/* Cover: preview + set/replace/remove. */}
                  <div className="flex flex-col gap-1">
                     <span className={SECTION_LABEL}>{t('MapView.place.coverLabel')}</span>
                     {coverUrl ? <img src={coverUrl} alt="" className="h-28 w-full rounded-md border border-border object-cover" /> : null}
                     <div className="flex items-center gap-2">
                        <button type="button" onClick={openCoverPicker} disabled={coverProcessing} className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm text-foreground hover:bg-accent disabled:opacity-60">
                           <ImagePlus className="h-4 w-4 text-muted-foreground" />
                           {coverAssetHash ? t('MapView.place.coverReplace') : t('MapView.place.coverSet')}
                        </button>
                        {coverAssetHash ? (
                           <button type="button" onClick={onRemoveCover} title={t('MapView.place.coverRemove')} aria-label={t('MapView.place.coverRemove')} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground">
                              <X className="h-4 w-4" />
                           </button>
                        ) : null}
                     </div>
                  </div>

                  {/* Name */}
                  <label className="flex flex-col gap-1">
                     <span className={SECTION_LABEL}>{t('MapView.place.nameLabel')}</span>
                     <input
                        value={nameBuffer}
                        onChange={(event) => setNameBuffer(event.target.value)}
                        onBlur={() => nameBuffer !== name && onRename(nameBuffer)}
                        placeholder={t('MapView.place.namePlaceholder')}
                        className={FIELD}
                     />
                  </label>

                  {editExtras}

                  {/* Description */}
                  <label className="flex flex-col gap-1">
                     <span className={SECTION_LABEL}>{t('MapView.place.descriptionLabel')}</span>
                     <textarea
                        value={bodyBuffer}
                        onChange={(event) => setBodyBuffer(event.target.value)}
                        onBlur={() => bodyBuffer !== (body ?? '') && onEditBody(bodyBuffer)}
                        rows={4}
                        placeholder={t('MapView.place.descriptionPlaceholder')}
                        className={`${FIELD} resize-y`}
                     />
                  </label>

                  {/* Tags (global library, mapLocation join) */}
                  <div className="flex flex-col gap-1">
                     <span className={SECTION_LABEL}>{t('MapView.place.tagsLabel')}</span>
                     <div className="overflow-hidden rounded-md border border-border">
                        <TagPicker entityType="mapLocation" entityId={placeId} />
                     </div>
                  </div>
               </div>

               <div className="flex justify-end gap-2 border-t border-border px-3 py-2">
                  <button type="button" onClick={() => setEditing(false)} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
                     {t('MapView.place.done')}
                  </button>
               </div>

               {/* Hidden file input + crop dialog for the cover upload pipeline. */}
               <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onCoverFileSelected} />
               {cropperDialog}
            </div>
         ) : (
            <div className="flex flex-col">
               {/* Cover hero (absent = no slot). */}
               {coverUrl ? <img src={coverUrl} alt="" className="h-40 w-full object-cover" /> : null}

               <div className="flex flex-col gap-3 p-3">
                  <div className="flex items-start justify-between gap-2">
                     <div className="flex min-w-0 flex-wrap gap-1">
                        {tags.map((tag) => (
                           <span key={tag.id} className="flex items-center gap-1 rounded-full border border-border bg-muted/50 py-0.5 pl-0.5 pr-2 text-xs text-foreground">
                              <TagGlyph tag={tag} className="h-4 w-4" />
                              <span className="max-w-[9rem] truncate">{tag.name}</span>
                           </span>
                        ))}
                     </div>
                     {/* Edit + delete are authoring: hidden in the map's locked View mode. */}
                     {!readOnly ? (
                        <div className="flex shrink-0 gap-1">
                           <button type="button" title={t('Common.edit')} aria-label={t('Common.edit')} onClick={() => setEditing(true)} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
                              <Pencil className="h-4 w-4" />
                           </button>
                           <button type="button" title={deleteLabel} aria-label={deleteLabel} onClick={onDelete} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
                              <Trash2 className="h-4 w-4" />
                           </button>
                        </div>
                     ) : null}
                  </div>

                  {body ? (
                     <div className="text-sm text-foreground [&_p:last-child]:mb-0">
                        <MarkdownContent content={body} />
                     </div>
                  ) : (
                     <p className="text-sm italic text-muted-foreground">{t('MapView.place.emptyBody')}</p>
                  )}

                  {actionSlot}
               </div>
            </div>
         )}
      </BoardFloatingWindow>
   );
}
