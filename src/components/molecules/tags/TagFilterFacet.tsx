// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Minus, Plus } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

// -- Component Imports --
import { TagChip } from './TagChip';

// -- Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { withExcludeToggled, withIncludeToggled, withMode } from '@/lib/tags/tagFilter';

// -- Type Imports --
import type { TagFilter } from '@/lib/tags/tagFilter';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * The controlled, surface-agnostic tag FILTER facet for the drawer's Filters panel. Renders one cycling
 * chip per active tag: neutral -> required (include) -> excluded -> neutral. Include narrows to items
 * carrying the tag (per the Any/All mode, shown only with two or more required); exclude removes items
 * carrying it. Renders nothing when the library is empty, so there is no dead facet.
 */

/** Which lane a tag currently sits in. */
type TagFilterState = 'neutral' | 'include' | 'exclude';

function stateOf(filter: TagFilter, id: string): TagFilterState {
   if (filter.include.includes(id)) return 'include';
   if (filter.exclude.includes(id)) return 'exclude';
   return 'neutral';
}

/** Advances a tag one step around the cycle neutral -> include -> exclude -> neutral. */
function cycle(filter: TagFilter, id: string): TagFilter {
   if (filter.include.includes(id)) return withExcludeToggled(filter, id); // include -> exclude
   if (filter.exclude.includes(id)) return withExcludeToggled(filter, id); // exclude -> neutral
   return withIncludeToggled(filter, id); // neutral -> include
}

/** One cycling tag button carrying its lane state visually and for a11y. */
function TagFilterChipButton({
   tag,
   state,
   touch,
   onCycle,
}: {
   tag: TagRecord;
   state: TagFilterState;
   touch: boolean;
   onCycle: () => void;
}) {
   const { t } = useTranslation();
   const ariaKey =
      state === 'include' ? 'Drawer.filters.tagIncludeAria' : state === 'exclude' ? 'Drawer.filters.tagExcludeAria' : 'Drawer.filters.tagNeutralAria';
   return (
      <button
         type="button"
         onClick={onCycle}
         aria-pressed={state !== 'neutral'}
         aria-label={t(ariaKey, { name: tag.name })}
         title={t('Drawer.filters.tagFilterHint')}
         className={cn(
            'inline-flex cursor-pointer items-center gap-1 rounded-sm p-0.5 transition',
            touch && 'p-1.5',
            state === 'include' && 'ring-2 ring-primary',
            state === 'exclude' && 'line-through opacity-50',
         )}
      >
         {state === 'include' && <Plus className="h-3 w-3 shrink-0 text-primary" />}
         {state === 'exclude' && <Minus className="h-3 w-3 shrink-0 text-destructive" />}
         <TagChip tag={tag} size="sm" />
      </button>
   );
}

export function TagFilterFacet({
   filter,
   onChange,
   wide = false,
   touch = false,
   showLabel = true,
}: {
   filter: TagFilter;
   onChange: (next: TagFilter) => void;
   wide?: boolean;
   touch?: boolean;
   /** Whether to render the "Tags" heading + hint above the chips (a host may supply its own section header). */
   showLabel?: boolean;
}) {
   const { t } = useTranslation();
   const library = useActiveTags();

   if (library.length === 0) return null;

   const showMode = filter.include.length >= 2;

   return (
      <div className={cn('flex flex-col gap-1', wide && 'col-span-full')}>
         {showLabel ? (
            <>
               <span className="text-xs font-medium text-muted-foreground">{t('Drawer.filters.tags')}</span>
               <span className="text-xs text-muted-foreground/80">{t('Drawer.filters.tagFilterHint')}</span>
            </>
         ) : null}
         <div className="flex flex-wrap gap-1">
            {library.map((tag) => (
               <TagFilterChipButton
                  key={tag.id}
                  tag={tag}
                  state={stateOf(filter, tag.id)}
                  touch={touch}
                  onCycle={() => onChange(cycle(filter, tag.id))}
               />
            ))}
         </div>
         {showMode && (
            <ToggleGroup
               type="single"
               size="sm"
               variant="outline"
               value={filter.mode}
               onValueChange={(value) => { if (value) onChange(withMode(filter, value as TagFilter['mode'])); }}
               className="mt-1 w-fit"
            >
               <ToggleGroupItem value="any" className={cn('px-2 text-xs', touch && 'h-9')}>{t('Drawer.filters.tagMatchAny')}</ToggleGroupItem>
               <ToggleGroupItem value="all" className={cn('px-2 text-xs', touch && 'h-9')}>{t('Drawer.filters.tagMatchAll')}</ToggleGroupItem>
            </ToggleGroup>
         )}
      </div>
   );
}
