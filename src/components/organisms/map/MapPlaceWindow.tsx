// -- React Imports --
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ImagePlus, Pencil, Trash2, X } from 'lucide-react';

// -- Component Imports --
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { TagPicker } from '@/components/molecules/tags/TagPicker';
import { TagChip } from '@/components/molecules/tags/TagChip';
import MarkdownContent from '@/components/molecules/MarkdownContent';
import { useScrollerAttach } from '@/components/ui/useScrollerAttach';

// -- Hook Imports --
import { useEntityTags } from '@/hooks/tags/useEntityTags';
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl';
import { useBufferedEdit, useDraftEdited } from '@/hooks/useBufferedEdit';
import { useImageUpload } from '@/hooks/useImageUpload';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { readableTextColor } from '@/lib/color';

// -- Type Imports --
import type { LucideIcon } from 'lucide-react';

/*
 * The shared "map place" detail window for both POIs and regions - a place has a name, tags, a markdown
 * description, and an optional cover image; it differs only in its ACTION (a POI opens its target, a region
 * enters its child), a compact appearance control on the name row (a POI's colour + icon, a region's fill
 * colour), and its edit EXTRAS after the description (a POI's target, a region's texture + scale). Reuses
 * `BoardFloatingWindow` (drag + pointer-bubble stop), the `mapLocation` tag join, and the shared image
 * pipeline. The window body carries no padding, so the tall content scrolls edge-to-edge while a footer stays
 * pinned to the bottom in both modes - the action button in view (only when there is one), the Done button in
 * edit. Edit order: Cover · [appearance + Name] · Description · {kind extras} · Tags. View-first: full-bleed
 * cover hero + tag chips + description; a pencil flips to a sectioned edit form. Chrome is theme-tokened.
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
   /** Compact appearance control rendered on the name row, before the name input (a POI's colour + icon, a region's fill). */
   nameAdornment?: ReactNode;
   /** Kind-specific extra edit controls after the description (a POI's target, a region's texture + scale). */
   editExtras?: ReactNode;
   /** Kind-specific top-level edit SECTIONS after {@link editExtras} (a region's Sub-area); each frames like the built-ins. */
   extraSections?: ReactNode;
   /** Kind-specific view-mode indicator rendered under the description (a region's linked-map / broken-link row). */
   viewExtras?: ReactNode;
   /** When true (the map's locked View mode), the window is display-only: no edit flip, rename, extras, or delete; the body, cover, and action stay. */
   readOnly?: boolean;
   /** Stable key under which this place kind's window size is remembered (POI vs region). */
   persistKey: string;
}

const SECTION_LABEL = 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';
const FIELD = 'w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none';
/** One edit-form group: own edge padding, hairline-separated from its neighbours by the column's `divide-y`. */
const SECTION = 'flex flex-col gap-1.5 p-3';
/** A footer pinned to the window bottom in both modes: flush, opaque over the frosted window surface, hairline-topped. */
const FOOTER = 'shrink-0 sticky bottom-0 border-t border-border bg-popover';

export function MapPlaceWindow(props: MapPlaceWindowProps) {
   const { placeId, name, body, coverAssetHash, headerIcon: HeaderIcon, headerColor, clipRect, initialScreen, cascadeIndex, zIndex, onFocus, initialEditing, untitledLabel, deleteLabel, onClose, onDelete, onRename, onEditBody, onSetCover, onRemoveCover, actionSlot, nameAdornment, editExtras, extraSections, viewExtras, readOnly, persistKey } = props;
   const { t } = useTranslation();
   const { tags } = useEntityTags('mapLocation', placeId);
   const { url: coverUrl } = useAssetObjectUrl(coverAssetHash ?? null);
   const { fileInputRef, open: openCoverPicker, isProcessing: coverProcessing, handleFileSelected: onCoverFileSelected, cropperDialog } = useImageUpload(onSetCover, { aspect: 'free' });

   // View mode never flips to edit, regardless of the fresh-place default.
   const [editingState, setEditing] = useState(initialEditing);
   const editing = editingState && !readOnly;
   const [nameBuffer, setNameBuffer] = useState(name);
   const [bodyBuffer, setBodyBuffer] = useState(body ?? '');
   const nameInputRef = useRef<HTMLInputElement>(null);
   const descriptionRef = useRef<HTMLTextAreaElement>(null);
   useScrollerAttach(descriptionRef);

   // The buffers do not follow the store, so only a typed one commits: a name changed elsewhere is not reverted.
   const [nameEdited, markNameEdited] = useDraftEdited(nameBuffer, name);
   const [bodyEdited, markBodyEdited] = useDraftEdited(bodyBuffer, body ?? '');
   const commitName = () => { if (nameEdited && nameBuffer !== name) onRename(nameBuffer); };
   const commitBody = () => { if (bodyEdited && bodyBuffer !== (body ?? '')) onEditBody(bodyBuffer); };
   useBufferedEdit(commitName);
   useBufferedEdit(commitBody);

   // A fresh-create window opens in edit; focus the name and select its default so the first keystroke replaces
   // it. The window shell opts out of the package's focus-on-open, so this explicit focus wins; a rAF lets it
   // land after the pop-in mounts the input.
   useEffect(() => {
      if (!editing || !initialEditing) return;
      const raf = requestAnimationFrame(() => {
         const input = nameInputRef.current;
         if (!input) return;
         input.focus();
         input.select();
      });
      return () => cancelAnimationFrame(raf);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- one-time on mount for the fresh-create case
   }, []);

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
            <div className="flex min-h-full flex-col">
               <div className="flex-1 divide-y divide-border">
                  {/* Cover: a full-width dashed dropzone when empty; the image with hover replace/remove when set. */}
                  <div className={SECTION}>
                     <span className={SECTION_LABEL}>{t('MapView.place.coverLabel')}</span>
                     {coverUrl ? (
                        <div className="group relative overflow-hidden rounded-md border border-border">
                           <img src={coverUrl} alt="" className="h-36 w-full object-cover" />
                           <div className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                              <button type="button" onClick={openCoverPicker} disabled={coverProcessing} title={t('MapView.place.coverReplace')} aria-label={t('MapView.place.coverReplace')} className="flex h-8 w-8 items-center justify-center rounded-sm border border-border bg-popover text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-60">
                                 <ImagePlus className="h-4 w-4" />
                              </button>
                              <button type="button" onClick={onRemoveCover} title={t('MapView.place.coverRemove')} aria-label={t('MapView.place.coverRemove')} className="flex h-8 w-8 items-center justify-center rounded-sm border border-border bg-popover text-muted-foreground hover:bg-accent hover:text-foreground">
                                 <X className="h-4 w-4" />
                              </button>
                           </div>
                        </div>
                     ) : (
                        <button type="button" onClick={openCoverPicker} disabled={coverProcessing} className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-border text-muted-foreground transition-colors hover:border-foreground hover:text-foreground disabled:cursor-default disabled:opacity-60">
                           <ImagePlus className="h-6 w-6" />
                           <span className="text-sm">{t('MapView.place.coverSet')}</span>
                        </button>
                     )}
                  </div>

                  {/* Name: the compact appearance control (if any) rides the row before the flex-filling input. */}
                  <label className={SECTION}>
                     <span className={SECTION_LABEL}>{t('MapView.place.nameLabel')}</span>
                     <div className="flex items-center gap-2">
                        {nameAdornment}
                        <input
                           ref={nameInputRef}
                           value={nameBuffer}
                           onChange={(event) => { setNameBuffer(event.target.value); markNameEdited(); }}
                           onBlur={commitName}
                           placeholder={t('MapView.place.namePlaceholder')}
                           className={cn(FIELD, 'min-w-0 flex-1')}
                        />
                     </div>
                  </label>

                  {/* Description */}
                  <label className={SECTION}>
                     <span className={SECTION_LABEL}>{t('MapView.place.descriptionLabel')}</span>
                     <textarea
                        ref={descriptionRef}
                        value={bodyBuffer}
                        onChange={(event) => { setBodyBuffer(event.target.value); markBodyEdited(); }}
                        onBlur={commitBody}
                        rows={4}
                        placeholder={t('MapView.place.descriptionPlaceholder')}
                        className={`${FIELD} resize-y`}
                     />
                  </label>

                  {/* Kind extras (a POI's target, a region's texture + scale). Framed like the others; internals owned by the slot. */}
                  {editExtras ? <div className="flex flex-col gap-3 p-3">{editExtras}</div> : null}

                  {/* Kind top-level sections (a region's Sub-area): rendered raw so each participates in the column divider. */}
                  {extraSections}

                  {/* Tags (global library, mapLocation join) */}
                  <div className={SECTION}>
                     <span className={SECTION_LABEL}>{t('MapView.place.tagsLabel')}</span>
                     <div className="overflow-hidden rounded-md border border-border">
                        <TagPicker entityType="mapLocation" entityId={placeId} />
                     </div>
                  </div>
               </div>

               <div className={`${FOOTER} flex justify-end gap-2 px-3 py-2`}>
                  <button type="button" onClick={() => setEditing(false)} className="rounded-sm bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
                     {t('MapView.place.done')}
                  </button>
               </div>

               {/* Hidden file input + crop dialog for the cover upload pipeline. */}
               <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onCoverFileSelected} />
               {cropperDialog}
            </div>
         ) : (
            <div className="flex min-h-full flex-col">
               <div className="flex-1">
                  {/* Cover hero (absent = no slot), full-bleed against the flush body. */}
                  {coverUrl ? <img src={coverUrl} alt="" className="h-40 w-full object-cover" /> : null}

                  <div className="flex flex-col gap-3 p-3">
                     <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap gap-1">
                           {tags.map((tag) => (
                              <TagChip key={tag.id} tag={tag} size="sm" />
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

                     {/* Kind view indicator (a region's linked-map / broken-link state). */}
                     {viewExtras}
                  </div>
               </div>

               {/* The action (a POI's Open, a region's Enter) pins to the bottom; a POI with no target passes none, so no empty footer. */}
               {actionSlot ? <div className={`${FOOTER} flex flex-col p-3`}>{actionSlot}</div> : null}
            </div>
         )}
      </BoardFloatingWindow>
   );
}
