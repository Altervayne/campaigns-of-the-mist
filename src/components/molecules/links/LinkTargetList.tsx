// -- React Imports --
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';
import { Hash, Globe, ChevronLeft, ChevronRight, FileType, Map as MapIcon, MapPin, Minus, Plus } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { getItemTypeIconComponent } from '@/lib/utils/drawer-icons';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';

// -- Data Imports --
import { queryItems, getItem } from '@/lib/drawer/drawerRepository';
import { folderPathNames, getDrawerFolderTreeVersion, subscribeDrawerFolderTree } from '@/lib/drawer/drawerFolderTree';
import { listRootMaps } from '@/lib/maps/mapRepository';
import { loadMapLinkChildren, type MapLinkChildren } from '@/lib/maps/mapLinkPicker';

// -- Portals Imports --
import { detectExternalUrl, entityForItemType } from '@/lib/portals/buildLinkToken';

// -- Type Imports --
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';
import type { GeneralItemType } from '@/lib/types/drawer';
import type { LinkInsertTarget } from '@/lib/portals/buildLinkToken';
import type { NoteHeading } from '@/lib/notes/noteOutline';
import type { MapNode } from '@/lib/types/map';

/*
 * The headless target-selection core shared by every link picker (the note toolbar today, board portals next).
 * ONE cmdk list, search-first, no upfront External/Internal choice: a URL-shaped input surfaces an "external"
 * result on top; optional in-document sections (a note host passes its headings) and saved drawer elements (via
 * the content-free `queryItems` index) fill the rest, grouped by kind. Picking a row CLASSIFIES it into a
 * `LinkInsertTarget` (the id-kind rule lives in `buildLinkToken`) and hands it to `onPick` with the target's own
 * name - the host decides what to do with it (splice `[label](href)`, set a portal target, ...). No editor here,
 * no markdown: this is the reusable middle, host-agnostic on purpose.
 *
 * Chrome, not paper: it floats on app-theme tokens (`getItemTypeIconComponent` for the row glyphs, `Hash` for a
 * section). SAVED elements only, because that's what `queryItems` returns. An entity/element row shows its
 * containing-folder PATH as a muted breadcrumb (middle-ellipsised when deep) so same-named items are
 * distinguishable; search matches the NAME and the folder path words (client-side, since the list owns its own
 * filtering), so "combat gob" narrows to the Goblin under Combat.
 */

/** The coarse group a drawer item falls into (order = display order below the same-note sections). */
type PickerCategory = 'notes' | 'boards' | 'characters' | 'pdfs' | 'cards' | 'trackers' | 'other';
const CATEGORY_ORDER: PickerCategory[] = ['notes', 'boards', 'characters', 'pdfs', 'cards', 'trackers', 'other'];

/** Buckets a drawer item type into its picker group. */
function categoryForType(type: GeneralItemType): PickerCategory {
   switch (type) {
      case 'NOTE': return 'notes';
      case 'FULL_BOARD': return 'boards';
      case 'FULL_CHARACTER_SHEET': return 'characters';
      case 'PDF': return 'pdfs';
      case 'STATUS_TRACKER':
      case 'STORY_TAG_TRACKER':
      case 'STORY_THEME_TRACKER': return 'trackers';
      case 'POST_IT':
      case 'JOURNAL': return 'other';
      default: return 'cards';
   }
}

const ITEM_CLASS =
   'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground';

interface LinkTargetListProps {
   /**
    * Called when a row is picked, with the classified target and the target's OWN name (the label fallback:
    * the URL, the heading text, or the drawer item's name). Entity rows resolve their entity id asynchronously
    * before firing, so a missing content id simply yields no pick.
    */
   onPick: (target: LinkInsertTarget, defaultName: string) => void;
   /** Optional in-document sections (a note host passes its headings); omitted by a non-note host = no group. */
   sections?: NoteHeading[];
   /** Fill the parent's height (a mobile full-height sheet) instead of the desktop popover's fixed cap. */
   fill?: boolean;
}

export function LinkTargetList({ onPick, sections, fill }: LinkTargetListProps) {
   const { t } = useTranslation();
   const [search, setSearch] = useState('');
   const [results, setResults] = useState<DrawerItemSummary[]>([]);
   // Root maps (their own store, NOT drawer items); picking one drills into its tree.
   const [maps, setMaps] = useState<MapNode[]>([]);
   // A picked PDF drops into a second step (whole document / a page) before it emits; null = the list is shown.
   const [pdfStep, setPdfStep] = useState<{ pdfId: string; name: string; pageCount: number } | null>(null);
   // A picked map drills into its tree: the trail (root -> current node) whose leaf's node/POIs/sub-areas are
   // shown. Null = the list. Walk down through sub-areas; back pops, or returns to the list at the root.
   const [mapStep, setMapStep] = useState<{ trail: { id: string; name: string }[] } | null>(null);

   // In-document sections, narrowed by the search text (client-side; the host handed us the full list).
   const matchedSections = useMemo(() => {
      const all = sections ?? [];
      const term = search.trim().toLowerCase();
      return term ? all.filter((heading) => heading.text.toLowerCase().includes(term)) : all;
   }, [sections, search]);

   // Drawer summaries, fetched ONCE when the picker opens (a link pick can't mutate the drawer mid-open, so
   // there's nothing to re-fetch). Filtering is client-side below so it can span the NAME and the folder PATH -
   // the server query only sorts by recency, so an empty search still shows the most-recent items first.
   useEffect(() => {
      let alive = true;
      void queryItems({ sort: { by: 'updatedAt', direction: 'desc' } }).then((list) => {
         if (alive) setResults(list);
      });
      void listRootMaps().then((list) => {
         if (alive) setMaps(list);
      });
      return () => { alive = false; };
   }, []);

   const externalUrl = useMemo(() => detectExternalUrl(search), [search]);

   // The folder-tree cache version: recompute the path-aware search/display whenever it warms or changes.
   const folderTreeVersion = useSyncExternalStore(subscribeDrawerFolderTree, getDrawerFolderTreeVersion);

   // Client-side cross-field search: each whitespace token must appear in the item's NAME or its folder PATH,
   // so "combat gob" narrows to the Goblin under Combat. Before the tree warms (version 0) the path is empty,
   // so it degrades to a name-only match - never a wrong drop. Capped so a deep drawer stays a compact list.
   const filteredResults = useMemo(() => {
      void folderTreeVersion;
      const warm = folderTreeVersion > 0;
      const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matches = tokens.length === 0 ? results : results.filter((item) => {
         const path = warm ? folderPathNames(item.parentFolderId).join(' ') : '';
         const haystack = `${item.name} ${path}`.toLowerCase();
         return tokens.every((token) => haystack.includes(token));
      });
      return matches.slice(0, 40);
   }, [results, search, folderTreeVersion]);

   // Group the filtered results by category, preserving `queryItems`' recency order within each.
   const grouped = useMemo(() => {
      const buckets = new Map<PickerCategory, DrawerItemSummary[]>();
      for (const item of filteredResults) {
         const category = categoryForType(item.type);
         (buckets.get(category) ?? buckets.set(category, []).get(category)!).push(item);
      }
      return CATEGORY_ORDER.map((category) => ({ category, items: buckets.get(category) ?? [] })).filter((group) => group.items.length > 0);
   }, [filteredResults]);

   // Root maps, name-filtered by the search tokens (maps carry no folder path).
   const filteredMaps = useMemo(() => {
      const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matches = tokens.length === 0 ? maps : maps.filter((map) => tokens.every((token) => map.name.toLowerCase().includes(token)));
      return matches.slice(0, 20);
   }, [maps, search]);

   const pickExternal = (url: string): void => onPick({ kind: 'external', url }, url);
   const openMapStep = (map: MapNode): void => setMapStep({ trail: [{ id: map.id, name: map.name.trim() || t('Tabs.untitled') }] });
   const drillMapArea = (area: { childMapId: string; label: string }): void =>
      setMapStep((step) => (step ? { trail: [...step.trail, { id: area.childMapId, name: area.label.trim() || t('MapView.region.untitled') }] } : step));
   const mapStepBack = (): void => setMapStep((step) => (step && step.trail.length > 1 ? { trail: step.trail.slice(0, -1) } : null));
   const pickMapNode = (nodeId: string, name: string): void => onPick({ kind: 'entity', entity: 'map', id: nodeId }, name);
   const pickMapPoi = (nodeId: string, poiId: string, name: string): void => onPick({ kind: 'entity', entity: 'map', id: nodeId, pin: poiId }, name);
   const pickSection = (slug: string, text: string): void => onPick({ kind: 'section', slug }, text);
   const pickDrawerItem = (item: DrawerItemSummary): void => {
      const entity = entityForItemType(item.type);
      const defaultName = item.name.trim() || t('Tabs.untitled');
      if (!entity) {
         onPick({ kind: 'element', drawerItemId: item.id }, defaultName);
         return;
      }
      // Entity link needs the ENTITY id (note/board/character/pdf id), which lives in the item's content.
      void getItem(item.id).then((record) => {
         const content = record ? (record.content as { id?: string; pageCount?: number }) : undefined;
         const entityId = content?.id;
         if (!entityId) return;
         // A PDF picks a page before it emits; everything else links straight through.
         if (entity === 'pdf') {
            setPdfStep({ pdfId: entityId, name: defaultName, pageCount: content?.pageCount ?? 1 });
            return;
         }
         onPick({ kind: 'entity', entity, id: entityId }, defaultName);
      });
   };

   const pickWholeDocument = (step: { pdfId: string; name: string }): void =>
      onPick({ kind: 'entity', entity: 'pdf', id: step.pdfId }, step.name);
   const pickPdfPage = (step: { pdfId: string; name: string }, page: number): void =>
      onPick({ kind: 'entity', entity: 'pdf', id: step.pdfId, page }, `${step.name} · p.${page}`);

   const showEmpty = !externalUrl && matchedSections.length === 0 && grouped.length === 0 && filteredMaps.length === 0;

   // A picked PDF takes over the panel with the page step until it emits or backs out.
   if (pdfStep) {
      return (
         <PdfPageStep
            step={pdfStep}
            fill={fill}
            onBack={() => setPdfStep(null)}
            onWholeDocument={() => pickWholeDocument(pdfStep)}
            onPage={(page) => pickPdfPage(pdfStep, page)}
         />
      );
   }

   // A picked map takes over the panel with the tree drill until a node/POI is chosen or it backs out.
   if (mapStep) {
      const node = mapStep.trail[mapStep.trail.length - 1];
      return (
         <MapNodeStep
            key={node.id}
            trail={mapStep.trail}
            node={node}
            fill={fill}
            onBack={mapStepBack}
            onDrill={drillMapArea}
            onPickNode={() => pickMapNode(node.id, node.name)}
            onPickPoi={(poiId, poiName) => pickMapPoi(node.id, poiId, poiName)}
         />
      );
   }

   return (
      <Command
         shouldFilter={false}
         className={cn(
            '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground',
            '[&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4 [&_[cmdk-item]_svg]:shrink-0',
            fill && 'flex min-h-0 flex-1 flex-col',
         )}
      >
         <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={t('NoteView.linkPicker.placeholder')}
            className="h-10 w-full shrink-0 border-b border-border bg-transparent px-3 text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
         />
         <Scroller className={cn(fill ? 'min-h-0 flex-1' : 'max-h-72')} viewportClassName="p-1">
         <Command.List>
            {showEmpty && <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('NoteView.linkPicker.empty')}</div>}

            {externalUrl && (
               <Command.Group heading={t('NoteView.linkPicker.groups.external')}>
                  <Command.Item value={`ext:${externalUrl}`} onSelect={() => pickExternal(externalUrl)} className={ITEM_CLASS}>
                     <Globe />
                     <span className="truncate">{t('NoteView.linkPicker.linkToUrl', { url: externalUrl })}</span>
                  </Command.Item>
               </Command.Group>
            )}

            {matchedSections.length > 0 && (
               <Command.Group heading={t('NoteView.linkPicker.groups.thisNote')}>
                  {matchedSections.map((heading, index) => (
                     <Command.Item
                        key={`${heading.slug}-${index}`}
                        value={`sec:${heading.slug}-${index}`}
                        onSelect={() => pickSection(heading.slug, heading.text)}
                        className={ITEM_CLASS}
                     >
                        <Hash />
                        <span style={{ paddingLeft: `${(heading.level - 1) * 0.75}rem` }} className="truncate">{heading.text}</span>
                     </Command.Item>
                  ))}
               </Command.Group>
            )}

            {grouped.map(({ category, items }) => (
               <Command.Group key={category} heading={t(`NoteView.linkPicker.groups.${category}`)}>
                  {items.map((item) => (
                     <DrawerRow
                        key={item.id}
                        item={item}
                        pathNames={folderTreeVersion > 0 ? folderPathNames(item.parentFolderId) : []}
                        onSelect={() => pickDrawerItem(item)}
                     />
                  ))}
               </Command.Group>
            ))}

            {filteredMaps.length > 0 && (
               <Command.Group heading={t('NoteView.linkPicker.groups.maps')}>
                  {filteredMaps.map((map) => (
                     <Command.Item key={map.id} value={`map:${map.id}`} onSelect={() => openMapStep(map)} className={ITEM_CLASS}>
                        <MapIcon />
                        <span className="truncate">{map.name.trim() || t('Tabs.untitled')}</span>
                     </Command.Item>
                  ))}
               </Command.Group>
            )}
         </Command.List>
         </Scroller>
      </Command>
   );
}

/**
 * Compact one-line breadcrumb for a folder path: `''` at root, the leaf alone for one level, `Root / Leaf`
 * for two, `Root / ... / Leaf` once deeper - so even a long path never blows out the row.
 */
function formatFolderPath(names: string[]): string {
   if (names.length === 0) return '';
   if (names.length === 1) return names[0];
   if (names.length === 2) return `${names[0]} / ${names[1]}`;
   return `${names[0]} / … / ${names[names.length - 1]}`;
}

/** A page-step row/button: same look as a picker item, but hover-driven since it lives outside the cmdk list. */
const STEP_ITEM_CLASS =
   'flex w-full cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground';

/**
 * The second step after a PDF is picked: link the whole document (the default), or a specific page. The page
 * input is clamped to `[1, pageCount]`; an empty or non-numeric value falls back to the whole document. Enter
 * confirms. Chrome, not paper - it floats on the same app-theme tokens as the list it replaces.
 */
function PdfPageStep({
   step,
   fill,
   onBack,
   onWholeDocument,
   onPage,
}: {
   step: { pdfId: string; name: string; pageCount: number };
   fill?: boolean;
   onBack: () => void;
   onWholeDocument: () => void;
   onPage: (page: number) => void;
}) {
   const { t } = useTranslation();
   const [pageText, setPageText] = useState('');

   // A valid in-range page links to it; empty or out-of-range falls back to the whole document.
   const confirm = (): void => {
      const page = Number.parseInt(pageText, 10);
      if (Number.isFinite(page) && page >= 1 && page <= step.pageCount) onPage(page);
      else onWholeDocument();
   };

   // Digits only, capped at the page count; empty stays empty (falls back to the whole document).
   const setClampedPage = (raw: string): void => {
      const digits = raw.replace(/\D/g, '');
      setPageText(digits === '' ? '' : String(Math.min(Number.parseInt(digits, 10), step.pageCount)));
   };
   const stepPage = (delta: number): void => {
      const current = Number.parseInt(pageText, 10);
      const base = Number.isFinite(current) ? current : 0;
      setPageText(String(Math.min(step.pageCount, Math.max(1, base + delta))));
   };

   return (
      <div className={cn('flex flex-col', fill && 'min-h-0 flex-1')}>
         <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-full shrink-0 items-center gap-2 border-b border-border px-3 text-sm text-popover-foreground outline-none hover:text-accent-foreground"
         >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium">{step.name}</span>
         </button>
         <div className="flex flex-col gap-1 p-1">
            <button type="button" onClick={onWholeDocument} className={STEP_ITEM_CLASS}>
               <FileType className="h-4 w-4 shrink-0" />
               <span className="truncate">{t('NoteView.linkPicker.pdfPage.wholeDocument')}</span>
            </button>
            <div className="flex items-center gap-2 px-2 py-1.5">
               <span className="shrink-0 text-xs font-medium text-muted-foreground">{t('NoteView.linkPicker.pdfPage.pageLabel')}</span>
               {/* A bespoke stepper, not a native number input - no OS spinner chrome. */}
               <div className="flex min-w-0 flex-1 items-center rounded-md border border-border focus-within:border-primary">
                  <button
                     type="button"
                     aria-label={t('NoteView.linkPicker.pdfPage.decrement')}
                     onClick={() => stepPage(-1)}
                     className="flex h-7 w-7 shrink-0 items-center justify-center rounded-l-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                     <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                     type="text"
                     inputMode="numeric"
                     value={pageText}
                     onChange={(event) => setClampedPage(event.target.value)}
                     onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                           event.preventDefault();
                           confirm();
                        }
                     }}
                     placeholder={t('NoteView.linkPicker.pdfPage.pagePlaceholder')}
                     className="min-w-0 flex-1 border-x border-border bg-transparent px-2 py-1 text-center text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                  <button
                     type="button"
                     aria-label={t('NoteView.linkPicker.pdfPage.increment')}
                     onClick={() => stepPage(1)}
                     className="flex h-7 w-7 shrink-0 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                     <Plus className="h-3.5 w-3.5" />
                  </button>
               </div>
               <span className="shrink-0 text-xs text-muted-foreground">{t('NoteView.linkPicker.pdfPage.ofCount', { count: step.pageCount })}</span>
            </div>
            <button type="button" onClick={confirm} className={STEP_ITEM_CLASS}>
               <Hash className="h-4 w-4 shrink-0" />
               <span className="truncate">{t('NoteView.linkPicker.pdfPage.linkToPage')}</span>
            </button>
         </div>
      </div>
   );
}

/**
 * The steps after a map is picked: link to THIS node (`cotm://map/<nodeId>`), link to one of its POIs
 * (`cotm://map/<nodeId>#<pinId>`), or drill into a sub-area (its child node) and repeat. The trail's leaf is
 * the shown node; back pops one level, or returns to the list at the root. Loads the node's children on each
 * step. Chrome, not paper - same app-theme tokens as the list it replaces.
 */
function MapNodeStep({
   trail,
   node,
   fill,
   onBack,
   onDrill,
   onPickNode,
   onPickPoi,
}: {
   trail: { id: string; name: string }[];
   node: { id: string; name: string };
   fill?: boolean;
   onBack: () => void;
   onDrill: (area: { childMapId: string; label: string }) => void;
   onPickNode: () => void;
   onPickPoi: (poiId: string, name: string) => void;
}) {
   const { t } = useTranslation();
   const [children, setChildren] = useState<MapLinkChildren | null>(null);

   // Load the shown node's POIs + sub-areas. Keyed by node id at the mount site, so a drill/back remounts
   // this fresh (children back to null) rather than briefly showing the previous node's children.
   useEffect(() => {
      let alive = true;
      void loadMapLinkChildren(node.id).then((result) => {
         if (alive) setChildren(result);
      });
      return () => { alive = false; };
   }, [node.id]);

   const atRoot = trail.length === 1;
   const linkHere = atRoot ? t('NoteView.linkPicker.mapStep.linkToMap') : t('NoteView.linkPicker.mapStep.linkToArea');
   const isEmpty = children !== null && children.pois.length === 0 && children.areas.length === 0;

   return (
      <div className={cn('flex flex-col', fill && 'min-h-0 flex-1')}>
         <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-full shrink-0 items-center gap-2 border-b border-border px-3 text-sm text-popover-foreground outline-none hover:text-accent-foreground"
         >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            <span className="truncate font-medium">{node.name}</span>
         </button>
         <Scroller className={cn(fill ? 'min-h-0 flex-1' : 'max-h-72')} viewportClassName="p-1">
            <div className="flex flex-col gap-1">
            <button type="button" onClick={onPickNode} className={STEP_ITEM_CLASS}>
               <MapIcon className="h-4 w-4 shrink-0" />
               <span className="truncate">{linkHere}</span>
            </button>

            {children === null ? null : (
               <>
                  {children.pois.length > 0 ? (
                     <>
                        <div className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{t('NoteView.linkPicker.mapStep.poisLabel')}</div>
                        {children.pois.map((poi) => {
                           const name = poi.name.trim() || t('MapView.poi.untitled');
                           return (
                              <button key={poi.id} type="button" onClick={() => onPickPoi(poi.id, name)} className={STEP_ITEM_CLASS}>
                                 <MapPin className="h-4 w-4 shrink-0" />
                                 <span className="truncate">{name}</span>
                              </button>
                           );
                        })}
                     </>
                  ) : null}

                  {children.areas.length > 0 ? (
                     <>
                        <div className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{t('NoteView.linkPicker.mapStep.areasLabel')}</div>
                        {children.areas.map((area) => (
                           <button key={area.childMapId} type="button" onClick={() => onDrill(area)} className={STEP_ITEM_CLASS}>
                              <MapIcon className="h-4 w-4 shrink-0" />
                              <span className="min-w-0 flex-1 truncate text-left">{area.label.trim() || t('MapView.region.untitled')}</span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                           </button>
                        ))}
                     </>
                  ) : null}

                  {isEmpty ? <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('NoteView.linkPicker.mapStep.empty')}</div> : null}
               </>
            )}
            </div>
         </Scroller>
      </div>
   );
}

/** One drawer result row: the type glyph, the item name (untitled falls back to a label), + its folder path. */
function DrawerRow({ item, pathNames, onSelect }: { item: DrawerItemSummary; pathNames: string[]; onSelect: () => void }) {
   const { t } = useTranslation();
   // `getItemTypeIconComponent` returns a stable module-level lucide component; static-components is a false
   // positive here (same as `CardRenderer`/`InternalLinkChip`).
   const Icon = getItemTypeIconComponent(item.type);
   const name = item.name.trim() || t('Tabs.untitled');
   // The muted path breadcrumb sits on its OWN line UNDER the name, so name and path each get the row's full
   // width (no side-by-side split). Empty (a root item, or the tree not yet warm) renders name-only, no line.
   const pathLabel = formatFolderPath(pathNames);
   return (
      <Command.Item value={`item:${item.id}`} onSelect={onSelect} className={ITEM_CLASS}>
         {/* eslint-disable-next-line react-hooks/static-components */}
         <Icon />
         <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">{name}</span>
            {pathLabel && <span className="truncate text-xs text-muted-foreground">{pathLabel}</span>}
         </span>
      </Command.Item>
   );
}
