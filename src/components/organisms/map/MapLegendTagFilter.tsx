// -- React Imports --
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MapLegendTagRow } from './MapLegendTagRow';

// -- Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The legend's Tags section: one eye-toggle row per tag actually applied to a place in the current node,
 * mirroring the Types rows above it. Clicking a row's eye hides that tag's POIs/regions (dimmed or removed per
 * the panel's visibility mode); its "only" button spotlights the tag. The "Tags" heading is suppressed when
 * the panel already shows a Types section, so the panel supplies one consistent header set.
 */

export function MapLegendTagFilter({ inUseTagIds, showLabel }: { inUseTagIds: ReadonlySet<string>; showLabel: boolean }) {
   const { t } = useTranslation();
   const library = useActiveTags();
   const hiddenTagIds = useMapStore((state) => state.hiddenTagIds);
   const { toggleTagHidden, soloTag } = useMapActions();

   // In library order, keep only tags applied to a place in this node.
   const rows = useMemo(() => library.filter((tag) => inUseTagIds.has(tag.id)), [library, inUseTagIds]);
   const inUseList = useMemo(() => rows.map((tag) => tag.id), [rows]);

   if (rows.length === 0) return null;
   const hidden = new Set(hiddenTagIds);

   return (
      <div className="flex flex-col gap-1">
         {showLabel ? <span className="px-1.5 text-xs font-medium text-muted-foreground">{t('MapView.legend.tags')}</span> : null}
         <ul className="flex flex-col gap-0.5">
            {rows.map((tag) => (
               <MapLegendTagRow
                  key={tag.id}
                  tag={tag}
                  hidden={hidden.has(tag.id)}
                  onToggle={() => toggleTagHidden(tag.id)}
                  onSolo={() => soloTag(tag.id, inUseList)}
               />
            ))}
         </ul>
      </div>
   );
}
