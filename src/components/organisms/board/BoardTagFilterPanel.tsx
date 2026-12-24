// -- React Imports --
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from 'zustand';

// -- Icon Imports --
import { EyeOff, SunDim, Tags, X } from 'lucide-react';

// -- Basic UI Imports --
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Scroller } from '@/components/ui/Scroller';

// -- Component Imports --
import { BoardTagFilterRow } from './BoardTagFilterRow';

// -- Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { BoardStore } from '@/lib/stores/boardStore';

/*
 * The board's tag filter: a floating top-left panel listing every tag in use on this board, each an eye
 * toggle that fades or removes the items carrying it (per the dim/hide switch), mirroring the map legend's
 * dim-not-hide idiom. Clicking a row's "only" spotlights that tag. Frosted board chrome, theme-token only, so
 * it stays palette-adaptive; screen-space, never inside the pan/zoom transform. Shows an empty hint when no
 * item on the board carries a tag yet.
 */

/** Frosted board-chrome recipe, theme tokens only (matches the tool bar / name pill). */
const BOARD_FROST = 'border border-border bg-card/90 backdrop-blur shadow-md';

interface BoardTagFilterPanelProps {
   store: BoardStore;
   /** Tags applied to at least one item on this board (from the membership hook). */
   inUseTagIds: ReadonlySet<string>;
   onClose: () => void;
}

export function BoardTagFilterPanel({ store, inUseTagIds, onClose }: BoardTagFilterPanelProps) {
   const { t } = useTranslation();
   const library = useActiveTags();
   const hiddenTagIds = useStore(store, (state) => state.tagFilterHiddenIds);
   const filterMode = useStore(store, (state) => state.tagFilterMode);
   const actions = useStore(store, (state) => state.actions);

   // In library order, keep only tags applied to an item on this board.
   const rows = useMemo(() => library.filter((tag) => inUseTagIds.has(tag.id)), [library, inUseTagIds]);
   const inUseList = useMemo(() => rows.map((tag) => tag.id), [rows]);
   const hidden = new Set(hiddenTagIds);
   const filterActive = hiddenTagIds.length > 0;

   return (
      <div
         // The panel sits inside the board clip; stop the pointer so interacting with it never pans.
         onPointerDown={(event) => event.stopPropagation()}
         className={cn('absolute left-4 top-3 z-40 flex max-h-[calc(100%-1.5rem)] w-56 flex-col rounded-md', BOARD_FROST)}
      >
         <div className="flex items-center gap-2 px-2.5 py-1.5">
            <Tags className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="flex-1 text-sm font-semibold text-foreground">{t('BoardView.tagFilter.title')}</span>
            {filterActive ? (
               <button type="button" onClick={() => actions.clearBoardTagFilter()} className="text-xs text-muted-foreground hover:text-foreground">
                  {t('BoardView.tagFilter.showAll')}
               </button>
            ) : null}
            <button
               type="button"
               onClick={onClose}
               title={t('BoardView.tagFilter.close')}
               aria-label={t('BoardView.tagFilter.close')}
               className="flex shrink-0 items-center justify-center rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
               <X className="h-3.5 w-3.5" />
            </button>
         </div>

         {rows.length === 0 ? (
            <div className="border-t border-border px-3 py-4 text-center text-xs text-muted-foreground">
               {t('BoardView.tagFilter.empty')}
            </div>
         ) : (
            <div className="flex min-h-0 flex-col gap-2 border-t border-border p-1.5">
               <Scroller className="min-h-0" viewportClassName="flex flex-col gap-0.5 overscroll-contain">
                  <ul className="flex flex-col gap-0.5">
                     {rows.map((tag) => (
                        <BoardTagFilterRow
                           key={tag.id}
                           tag={tag}
                           hidden={hidden.has(tag.id)}
                           onToggle={() => actions.toggleBoardTagHidden(tag.id)}
                           onSolo={() => actions.soloBoardTag(tag.id, inUseList)}
                        />
                     ))}
                  </ul>
               </Scroller>

               {/* The switch governing how filtered items render: faded but usable, or removed. */}
               <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                  <span className="px-1.5 text-xs text-muted-foreground">{t('BoardView.tagFilter.visibilityModeLabel')}</span>
                  <ToggleGroup
                     type="single"
                     size="sm"
                     variant="outline"
                     value={filterMode}
                     onValueChange={(value) => { if (value) actions.setBoardTagFilterMode(value as 'dim' | 'hide'); }}
                     className="w-fit"
                     aria-label={t('BoardView.tagFilter.visibilityModeLabel')}
                  >
                     <ToggleGroupItem value="dim" className="gap-1 px-2 text-xs" title={t('BoardView.tagFilter.visibilityDimHint')}>
                        <SunDim className="h-3.5 w-3.5" />
                        {t('BoardView.tagFilter.visibilityDim')}
                     </ToggleGroupItem>
                     <ToggleGroupItem value="hide" className="gap-1 px-2 text-xs" title={t('BoardView.tagFilter.visibilityHideHint')}>
                        <EyeOff className="h-3.5 w-3.5" />
                        {t('BoardView.tagFilter.visibilityHide')}
                     </ToggleGroupItem>
                  </ToggleGroup>
               </div>
            </div>
         )}
      </div>
   );
}
