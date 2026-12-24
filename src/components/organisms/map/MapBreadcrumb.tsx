// -- React Imports --
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, CornerLeftUp } from 'lucide-react';

// -- Hook Imports --
import { useBufferedEdit, useDraftEdited } from '@/hooks/useBufferedEdit';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

/*
 * The depth-trail breadcrumb: a top-center bar showing Root -> ... -> Current, each ancestor crumb a
 * click-to-fly-back button, plus an up-one-level control (mirrors Esc) once descended. The CURRENT crumb
 * double-clicks into an inline rename - the only place to name the top-level map (a child map is also
 * reachable here, and its name stays in sync with the region that opens it). Shown whenever a map is active,
 * including a lone root, so the current map's name is always visible and editable. Centering is nudged right
 * to clear the left legend rail. Theme-tokened.
 */

export function MapBreadcrumb() {
   const { t } = useTranslation();
   const trail = useMapStore((state) => state.nav.trail);
   const { goToTrailNode, goUp, rename } = useMapActions();
   const { renameMapTab } = useTabManagerActions();
   const [editing, setEditing] = useState(false);
   const [draft, setDraft] = useState('');

   const currentIndex = trail.length - 1;
   const current = trail.at(-1);

   const [edited, markEdited] = useDraftEdited(draft.trim(), current?.name ?? '');

   const commitDraft = () => {
      const name = draft.trim();
      if (!edited || !current || !name || name === current.name) return;
      void rename(name);
      // Mirror the rename onto the tab denorm immediately, at any depth. The tab is keyed by its lineage
      // root (== activeMapId) and its title tracks the displayed node, so a descended rename shows the
      // current node's name. The store subscription mirrors this too, but the direct call is race-free.
      const rootId = useMapStore.getState().activeMapId;
      if (rootId) renameMapTab(rootId, name);
   };
   useBufferedEdit(() => { if (editing) commitDraft(); });

   if (!current) return null; // no map active

   const startEdit = () => { setDraft(current.name); setEditing(true); };
   const commitEdit = () => {
      commitDraft();
      setEditing(false);
   };

   return (
      <div className={cn('pointer-events-auto absolute left-[calc(50%+24px)] top-3 z-20 flex max-w-[80%] -translate-x-1/2 items-center gap-1 rounded-md px-2 py-1', MAP_FROST)} data-tutorial="map-breadcrumb">
         {trail.length > 1 ? (
            <button
               type="button"
               onClick={goUp}
               title={t('MapView.breadcrumb.up')}
               aria-label={t('MapView.breadcrumb.up')}
               className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
               <CornerLeftUp className="h-4 w-4" />
            </button>
         ) : null}

         <Scroller orientation="horizontal" className="min-w-0">
         <div className="flex w-max items-center gap-0.5">
            {trail.map((node, index) => {
               const isCurrent = index === currentIndex;
               const label = node.name.trim() || (index === 0 ? t('MapView.breadcrumb.root') : t('MapView.breadcrumb.area'));
               return (
                  // Positional key: a reused map can appear twice in one trail, so its id is not unique here.
                  <Fragment key={`${node.id}:${index}`}>
                     {index > 0 ? <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" /> : null}
                     {isCurrent && editing ? (
                        <input
                           autoFocus
                           value={draft}
                           onChange={(event) => { setDraft(event.target.value); markEdited(); }}
                           onBlur={commitEdit}
                           onKeyDown={(event) => { if (event.key === 'Enter') commitEdit(); else if (event.key === 'Escape') setEditing(false); }}
                           aria-label={t('MapView.breadcrumb.rename')}
                           className="w-[16rem] max-w-[16rem] rounded-sm bg-transparent px-2.5 py-0.5 text-base font-semibold text-foreground outline-none ring-1 ring-ring"
                        />
                     ) : (
                        <button
                           type="button"
                           onClick={isCurrent ? startEdit : () => goToTrailNode(index)}
                           title={isCurrent ? t('MapView.breadcrumb.rename') : undefined}
                           className={cn(
                              'truncate rounded-sm px-2.5 py-0.5 transition-colors',
                              isCurrent
                                 ? 'max-w-[18rem] cursor-text text-base font-semibold text-foreground hover:bg-muted/60'
                                 : 'max-w-[12rem] text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                           )}
                        >
                           {label}
                        </button>
                     )}
                  </Fragment>
               );
            })}
         </div>
         </Scroller>
      </div>
   );
}
