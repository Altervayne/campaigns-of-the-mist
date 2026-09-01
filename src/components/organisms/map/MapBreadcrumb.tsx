// -- React Imports --
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, CornerLeftUp } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The depth-trail breadcrumb: a top-center bar showing Root -> ... -> Current, each crumb a click-to-fly-back
 * button, plus an up-one-level control (mirrors Esc). Centering is nudged right to clear the left legend rail.
 * Shows the tree position so a GM never feels lost; hidden at a lone root with no descent, where there is
 * nothing to navigate. Theme-tokened.
 */

export function MapBreadcrumb() {
   const { t } = useTranslation();
   const trail = useMapStore((state) => state.nav.trail);
   const { goToTrailNode, goUp } = useMapActions();

   if (trail.length <= 1) return null; // at the root: nothing to trail

   const currentIndex = trail.length - 1;

   return (
      <div className={cn('pointer-events-auto absolute left-[calc(50%+24px)] top-3 z-20 flex max-w-[80%] -translate-x-1/2 items-center gap-1 rounded-lg px-2 py-1', MAP_FROST)}>
         <button
            type="button"
            onClick={goUp}
            title={t('MapView.breadcrumb.up')}
            aria-label={t('MapView.breadcrumb.up')}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
         >
            <CornerLeftUp className="h-3.5 w-3.5" />
         </button>

         <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
            {trail.map((node, index) => {
               const isCurrent = index === currentIndex;
               const label = node.name.trim() || (index === 0 ? t('MapView.breadcrumb.root') : t('MapView.breadcrumb.area'));
               return (
                  <Fragment key={node.id}>
                     {index > 0 ? <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/60" /> : null}
                     <button
                        type="button"
                        onClick={isCurrent ? undefined : () => goToTrailNode(index)}
                        disabled={isCurrent}
                        className={cn(
                           'max-w-[10rem] truncate rounded-full px-2 py-0.5 text-xs transition-colors',
                           isCurrent
                              ? 'font-semibold text-foreground'
                              : 'text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        )}
                     >
                        {label}
                     </button>
                  </Fragment>
               );
            })}
         </div>
      </div>
   );
}
